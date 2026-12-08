import type { Action, RowNode, SplitLayout, SplitPane } from "@dashfoo/core";
import { resizeSplit, settleSplit } from "@dashfoo/core";
import type { SnapGrid } from "@dashfoo/core/internal";
import { snapEnabled, snapSplit } from "@dashfoo/core/internal";

import type { MeasureOptions, SplitMeasure } from "./split-measure";
import { clearLayout, measureSplit, writeLayout } from "./split-measure";

/** A split mid-resize, in layout pixels: what `onResize` reports on every frame of a drag. */
type SplitResizeEvent = {
  /** The boundary being moved: `0` is the one after the first child. */
  boundary: number;
  collapsed: Array<boolean>;
  rowId: string;
  sizes: Array<number>;
};

type ResizePreview = "panes" | "splitter";

type SessionOptions = MeasureOptions & {
  dispatch: (action: Action) => void;
  /** Must have rendered the change by the time it returns, unless `ended`: the commit that follows renders it. */
  onLiveCollapse: (collapsed: ReadonlyMap<string, boolean> | null, ended: boolean) => void;
  onResize: ((event: SplitResizeEvent) => void) | undefined;
  preview: ResizePreview;
  snap: SnapGrid;
};

type SplitSession = {
  /** Ends the gesture without committing: the split it measured is not the one on screen any more. */
  abandon: () => void;
  /** Moves the boundary by a pointer travel in screen pixels along the split's axis. */
  drag: (travel: number) => void;
  /** Commits where the gesture got to: a cancelled one leaves the split as the user last saw it. */
  end: () => void;
  /** Moves the boundary so the two panes beside it share their space evenly. */
  equalize: () => void;
  horizontal: boolean;
  /** Moves the boundary by layout pixels toward the end of the split, whichever way it reads. */
  shift: (delta: number) => void;
  /** Moves the boundary by layout pixels to the right or down on screen. */
  step: (distance: number) => void;
};

const SPLITTER_OFFSET = "--dashfoo-splitter-offset";
const SNAPPED = "data-dashfoo-snapped";
const SNAPPING = "data-dashfoo-snapping";
const RESIZING = "data-dashfoo-resizing";
const LIMIT = "data-dashfoo-limit";

/** Layout pixels a boundary may trail the pointer before it counts as held back by a limit. */
const LIMIT_SLACK = 0.5;

type Limit = "down" | "left" | "right" | "up";

/** The way the pointer went past where the boundary can follow, on screen. */
const limitOf = (
  travel: number,
  moved: number,
  measure: SplitMeasure,
  node: RowNode,
): Limit | null => {
  if (Math.abs(travel) - Math.abs(moved) <= LIMIT_SLACK) {
    return null;
  }

  if (node.orientation === "row") {
    return travel * measure.direction < 0 ? "left" : "right";
  }

  return travel < 0 ? "up" : "down";
};

/** An arrow key ignores the drag threshold: at its minimum a pane collapses, and a collapsed one opens, on the first press. */
const keyboardPanes = (measure: SplitMeasure, boundary: number): Array<SplitPane> =>
  measure.panes.map((pane, index) => {
    const beside = index === boundary || index === boundary + 1;
    const atEdge = pane.collapsed || (measure.layout.sizes[index] ?? 0) - pane.min <= LIMIT_SLACK;

    return beside && atEdge ? { ...pane, collapseThreshold: 0 } : pane;
  });

const boundaryPosition = (layout: SplitLayout, boundary: number): number =>
  layout.sizes.slice(0, boundary + 1).reduce((sum, size) => sum + size, 0);

const sameLayout = (a: SplitLayout, b: SplitLayout): boolean =>
  a.sizes.length === b.sizes.length &&
  a.sizes.every((size, index) => Math.abs(size - (b.sizes[index] ?? 0)) < 0.01) &&
  a.collapsed.every((value, index) => value === b.collapsed[index]);

const liveCollapse = (
  node: RowNode,
  start: SplitLayout,
  layout: SplitLayout,
): ReadonlyMap<string, boolean> | null => {
  const changed = new Map<string, boolean>();

  for (const [index, child] of node.children.entries()) {
    if (layout.collapsed[index] !== start.collapsed[index]) {
      changed.set(child.id, layout.collapsed[index] === true);
    }
  }

  return changed.size === 0 ? null : changed;
};

/**
 * One action per gesture, carrying everything it changed: the new sizes and
 * every collapse or expand it crossed, so the split lands where it was released.
 */
const commitLayout = (
  measure: SplitMeasure,
  layout: SplitLayout,
  { dispatch, node }: Pick<SessionOptions, "dispatch" | "node">,
): void => {
  const { sizes, weights } = settleSplit(node, layout, measure.context);

  const collapsed = layout.collapsed.map((value, index) =>
    value === measure.layout.collapsed[index] ? null : value,
  );

  const action: Extract<Action, { type: "adjustSplit" }> = {
    rowId: node.id,
    type: "adjustSplit",
    weights,
  };

  if (sizes.some((size) => size !== null)) {
    action.sizes = sizes;
  }

  if (collapsed.some((value) => value !== null)) {
    action.collapsed = collapsed;
  }

  dispatch(action);
};

/**
 * One resize of one boundary, from the single measurement it starts with to
 * the single action it ends with. Everything between is arithmetic on that
 * measurement and writes to the DOM.
 */
const beginSplitSession = (
  group: HTMLElement,
  splitter: HTMLElement,
  boundary: number,
  options: SessionOptions,
): SplitSession => {
  const { node, onLiveCollapse, onResize, preview, snap } = options;
  const measure = measureSplit(group, options);
  const snapping = snapEnabled(snap);
  let layout = measure.layout;
  let live: ReadonlyMap<string, boolean> | null = null;
  let snapped = false;
  let limit: Limit | null = null;
  let over = false;

  group.setAttribute(RESIZING, "");

  const markLimit = (next: Limit | null): void => {
    if (next !== limit) {
      limit = next;

      if (next) {
        splitter.setAttribute(LIMIT, next);
      } else {
        splitter.removeAttribute(LIMIT);
      }
    }
  };

  const markSnapped = (next: boolean): void => {
    if (next !== snapped) {
      snapped = next;
      splitter.toggleAttribute(SNAPPED, next);
      group.toggleAttribute(SNAPPING, next);
    }
  };

  const apply = (delta: number, panes = measure.panes, snaps = snapping): void => {
    if (over) {
      return;
    }

    const resized = resizeSplit(panes, measure.layout.sizes, boundary, delta);
    const start = boundaryPosition(measure.layout, boundary);

    markLimit(limitOf(delta, boundaryPosition(resized, boundary) - start, measure, node));

    // A press that moved nothing must not snap: a click near a grid line is not a resize.
    const next =
      snaps && !sameLayout(resized, measure.layout)
        ? snapSplit(panes, resized, boundary, snap)
        : { layout: resized, snapped: false };

    if (sameLayout(next.layout, layout)) {
      return;
    }

    ({ layout } = next);
    markSnapped(next.snapped);

    if (preview === "splitter") {
      const offset = (boundaryPosition(layout, boundary) - start) * measure.direction;

      splitter.style.setProperty(SPLITTER_OFFSET, `${offset}px`);
    } else {
      const nextLive = liveCollapse(node, measure.layout, layout);

      // Before the write: a pane that sizes itself has to be showing its strip by then.
      if (String([...(nextLive ?? [])]) !== String([...(live ?? [])])) {
        live = nextLive;
        onLiveCollapse(live, false);
      }

      writeLayout(measure, node, layout);
    }

    onResize?.({ boundary, collapsed: layout.collapsed, rowId: node.id, sizes: layout.sizes });
  };

  /** Whether this call is the one that ended the gesture. */
  const release = (): boolean => {
    if (over) {
      return false;
    }

    over = true;
    group.removeAttribute(RESIZING);
    markSnapped(false);
    markLimit(null);
    splitter.style.removeProperty(SPLITTER_OFFSET);
    clearLayout(measure);

    if (live !== null) {
      onLiveCollapse(null, true);
    }

    return true;
  };

  return {
    abandon: () => {
      release();
    },
    drag: (travel) => {
      apply((travel / measure.scale) * measure.direction);
    },
    end: () => {
      if (release() && !sameLayout(layout, measure.layout)) {
        commitLayout(measure, layout, options);
      }
    },
    equalize: () => {
      const pair = [boundary, boundary + 1];
      const [before, after] = pair.map((index) => measure.panes[index]);

      if (!before || !after || [before, after].some((pane) => pane.collapsed || pane.locked)) {
        return;
      }

      // Only the two panes beside the splitter move: nothing is pushed, collapsed or snapped.
      const panes = measure.panes.map((pane, index) =>
        pair.includes(index) ? { ...pane, collapsible: false } : { ...pane, locked: true },
      );

      const sizeOf = (index: number): number => measure.layout.sizes[index] ?? 0;

      apply((sizeOf(boundary + 1) - sizeOf(boundary)) / 2, panes, false);
    },
    horizontal: node.orientation === "row",
    // The far end is the limit itself, not the snap line nearest to it.
    shift: (delta) => {
      apply(delta, measure.panes, false);
    },
    step: (distance) => {
      const delta = distance * measure.direction;
      const panes = keyboardPanes(measure, boundary);

      apply(delta, panes);

      // A step shorter than the snap threshold would be pulled straight back to the line it left.
      if (sameLayout(layout, measure.layout)) {
        apply(delta, panes, false);
      }
    },
  };
};

export { beginSplitSession, RESIZING };

export type { ResizePreview, SessionOptions, SplitResizeEvent, SplitSession };
