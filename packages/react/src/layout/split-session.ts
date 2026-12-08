import type { Action, RowNode, SplitLayout } from "@dashfoo/core";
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

type CommitOptions = MeasureOptions & { dispatch: (action: Action) => void; snap: SnapGrid };

type SessionOptions = CommitOptions & {
  /** Must have rendered the change by the time it returns, unless `ended`: the commit that follows renders it. */
  onLiveCollapse: (collapsed: ReadonlyMap<string, boolean> | null, ended: boolean) => void;
  onResize: ((event: SplitResizeEvent) => void) | undefined;
  preview: ResizePreview;
};

type SplitSession = {
  /** Ends the gesture without committing: the split it measured is not the one on screen any more. */
  abandon: () => void;
  /** Moves the boundary by a pointer travel in screen pixels along the split's axis. */
  drag: (travel: number) => void;
  /** Commits where the gesture got to: a cancelled one leaves the split as the user last saw it. */
  end: () => void;
  horizontal: boolean;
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

const boundaryPosition = (layout: SplitLayout, boundary: number): number =>
  layout.sizes.slice(0, boundary + 1).reduce((sum, size) => sum + size, 0);

const sameLayout = (a: SplitLayout, b: SplitLayout): boolean =>
  a.sizes.length === b.sizes.length &&
  a.sizes.every((size, index) => Math.abs(size - (b.sizes[index] ?? 0)) < 0.01) &&
  a.collapsed.every((value, index) => value === b.collapsed[index]);

const sameCollapse = (a: SplitLayout, b: SplitLayout): boolean =>
  a.collapsed.every((value, index) => value === b.collapsed[index]);

const liveCollapse = (
  node: RowNode,
  start: SplitLayout,
  layout: SplitLayout,
): ReadonlyMap<string, boolean> | null =>
  sameCollapse(start, layout)
    ? null
    : new Map(
        node.children.flatMap((child, index): Array<[string, boolean]> =>
          layout.collapsed[index] === start.collapsed[index]
            ? []
            : [[child.id, layout.collapsed[index] === true]],
        ),
      );

/** A press that moved nothing must not snap: a click near a grid line is not a resize. */
const snapTo = (
  measure: SplitMeasure,
  resized: SplitLayout,
  boundary: number,
  snap: SnapGrid | null,
): { layout: SplitLayout; snapped: boolean } =>
  snap && !sameLayout(resized, measure.layout)
    ? snapSplit(measure.panes, resized, boundary, snap)
    : { layout: resized, snapped: false };

/**
 * One action per gesture, carrying everything it changed: the new sizes and
 * every collapse or expand it crossed, so the split lands where it was released.
 */
const commitLayout = (
  measure: SplitMeasure,
  layout: SplitLayout,
  { dispatch, node }: Pick<CommitOptions, "dispatch" | "node">,
): void => {
  if (sameLayout(layout, measure.layout)) {
    return;
  }

  const children: Extract<Action, { type: "adjustSplit" }>["children"] = settleSplit(
    node,
    layout,
    measure.context,
  );

  // With no weighted pane to take the difference, the sizes are shares of the row: all of them land where they were released.
  const shared = node.children.every(
    (child, index) => child.size !== undefined || layout.collapsed[index] === true,
  );

  for (const [index, child] of children.entries()) {
    const moved = Math.abs((layout.sizes[index] ?? 0) - (measure.layout.sizes[index] ?? 0));

    if (layout.collapsed[index] !== measure.layout.collapsed[index]) {
      child.collapsed = layout.collapsed[index] === true;
    }

    // A size the gesture left alone keeps the value it was declared with, not the pixels it was drawn at.
    if (!shared && moved < 0.01) {
      delete child.size;
    }
  }

  dispatch({ children, rowId: node.id, type: "adjustSplit" });
};

/**
 * One drag of one boundary, from the single measurement it starts with to the
 * single action it ends with. Everything between is arithmetic on that
 * measurement and writes to the DOM.
 */
const beginSplitSession = (
  group: HTMLElement,
  splitter: HTMLElement,
  boundary: number,
  options: SessionOptions,
): SplitSession => {
  const { node, onLiveCollapse, onResize, preview } = options;
  const measure = measureSplit(group, options);
  const snap = snapEnabled(options.snap) ? options.snap : null;
  const start = boundaryPosition(measure.layout, boundary);
  let layout = measure.layout;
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

  const show = (next: SplitLayout): void => {
    const flipped = !sameCollapse(next, layout);

    layout = next;

    if (preview === "splitter") {
      const offset = (boundaryPosition(layout, boundary) - start) * measure.direction;

      splitter.style.setProperty(SPLITTER_OFFSET, `${offset}px`);
    } else {
      // Before the write: a pane that sizes itself has to be showing its strip by then.
      if (flipped) {
        onLiveCollapse(liveCollapse(node, measure.layout, layout), false);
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

    if (preview === "panes" && !sameCollapse(layout, measure.layout)) {
      onLiveCollapse(null, true);
    }

    return true;
  };

  return {
    abandon: () => {
      release();
    },
    drag: (travel) => {
      if (over) {
        return;
      }

      const delta = (travel / measure.scale) * measure.direction;
      const resized = resizeSplit(measure.panes, measure.layout.sizes, boundary, delta);
      const next = snapTo(measure, resized, boundary, snap);

      markLimit(limitOf(delta, boundaryPosition(resized, boundary) - start, measure, node));

      if (!sameLayout(next.layout, layout)) {
        markSnapped(next.snapped);
        show(next.layout);
      }
    },
    end: () => {
      if (release()) {
        commitLayout(measure, layout, options);
      }
    },
    horizontal: node.orientation === "row",
  };
};

export { beginSplitSession, commitLayout, RESIZING, sameLayout, snapTo };

export type { CommitOptions, ResizePreview, SessionOptions, SplitResizeEvent, SplitSession };
