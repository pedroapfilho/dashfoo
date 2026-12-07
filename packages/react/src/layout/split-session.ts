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

type SessionOptions = MeasureOptions & {
  dispatch: (action: Action) => void;
  onLiveCollapse: (collapsed: ReadonlyMap<string, boolean> | null) => void;
  onResize: ((event: SplitResizeEvent) => void) | undefined;
  preview: ResizePreview;
  snap: SnapGrid;
};

type SplitSession = {
  /** Moves the boundary by a pointer travel in screen pixels along the split's axis. */
  drag: (travel: number) => void;
  end: (commit: boolean) => void;
  /** Moves the boundary so the two panes beside it share their space evenly. */
  equalize: () => void;
  horizontal: boolean;
  /** Moves the boundary by layout pixels toward the end of the split, whichever way it reads. */
  shift: (delta: number) => void;
};

const SPLITTER_OFFSET = "--dashfoo-splitter-offset";
const SNAPPED = "data-dashfoo-snapped";
const SNAPPING = "data-dashfoo-snapping";
const RESIZING = "data-dashfoo-resizing";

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

/** One action per gesture: a collapse or expand when the resize crossed one, else the new sizes. */
const commitLayout = (
  measure: SplitMeasure,
  layout: SplitLayout,
  { dispatch, node }: Pick<SessionOptions, "dispatch" | "node">,
): void => {
  for (const [index, child] of node.children.entries()) {
    if (layout.collapsed[index] !== measure.layout.collapsed[index]) {
      dispatch({
        collapsed: layout.collapsed[index] === true,
        tabsetId: child.id,
        type: "setTabsetCollapsed",
      });

      return;
    }
  }

  const { sizes, weights } = settleSplit(node, layout, measure.context);

  dispatch(
    sizes.some((size) => size !== null)
      ? { rowId: node.id, sizes, type: "adjustSplit", weights }
      : { rowId: node.id, type: "adjustSplit", weights },
  );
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

  group.setAttribute(RESIZING, "");

  const markSnapped = (next: boolean): void => {
    if (next !== snapped) {
      snapped = next;
      splitter.toggleAttribute(SNAPPED, next);
      group.toggleAttribute(SNAPPING, next);
    }
  };

  const apply = (delta: number): void => {
    const resized = resizeSplit(measure.panes, measure.layout.sizes, boundary, delta);

    const next = snapping
      ? snapSplit(measure.panes, resized, boundary, snap)
      : { layout: resized, snapped: false };

    if (sameLayout(next.layout, layout)) {
      return;
    }

    ({ layout } = next);
    markSnapped(next.snapped);

    if (preview === "splitter") {
      const offset =
        (boundaryPosition(layout, boundary) - boundaryPosition(measure.layout, boundary)) *
        measure.direction;

      splitter.style.setProperty(SPLITTER_OFFSET, `${offset}px`);
    } else {
      writeLayout(measure, node, layout);

      const nextLive = liveCollapse(node, measure.layout, layout);

      if (String([...(nextLive ?? [])]) !== String([...(live ?? [])])) {
        live = nextLive;
        onLiveCollapse(live);
      }
    }

    onResize?.({ boundary, collapsed: layout.collapsed, rowId: node.id, sizes: layout.sizes });
  };

  return {
    drag: (travel) => {
      apply((travel / measure.scale) * measure.direction);
    },
    end: (commit) => {
      group.removeAttribute(RESIZING);
      markSnapped(false);
      splitter.style.removeProperty(SPLITTER_OFFSET);
      clearLayout(measure);

      if (live !== null) {
        onLiveCollapse(null);
      }

      if (commit && !sameLayout(layout, measure.layout)) {
        commitLayout(measure, layout, options);
      }
    },
    equalize: () => {
      const before = measure.layout.sizes[boundary] ?? 0;
      const after = measure.layout.sizes[boundary + 1] ?? 0;

      apply((after - before) / 2);
    },
    horizontal: node.orientation === "row",
    shift: apply,
  };
};

export { beginSplitSession };

export type { ResizePreview, SessionOptions, SplitResizeEvent, SplitSession };
