import type { Dimension, RowNode } from "../model/schema";
import type { SnapGrid } from "../snap/snap";
import { decideSnap } from "../snap/snap";

import type { DimensionContext } from "./dimension";
import { fromPixels } from "./dimension";
import type { SplitLayout, SplitPane } from "./split";

type SplitCommit = { sizes: Array<Dimension | null>; weights: Array<number> };

const WEIGHT_PRECISION = 1e4;
const SNAP_EPSILON = 0.01;

/**
 * Measured pixels back into the model's terms. A child with a definite `size`
 * keeps its unit; the rest become weights on the scale the row already used, so
 * a drag never turns `1 : 1` into `412 : 388`.
 */
const settleSplit = (row: RowNode, layout: SplitLayout, context: DimensionContext): SplitCommit => {
  let weightTotal = 0;
  let pixelTotal = 0;

  const shares = (index: number): boolean =>
    layout.collapsed[index] !== true && row.children[index]?.size === undefined;

  for (const [index, child] of row.children.entries()) {
    if (shares(index)) {
      weightTotal += child.weight;
      pixelTotal += layout.sizes[index] ?? 0;
    }
  }

  const scale = pixelTotal > 0 && weightTotal > 0 ? weightTotal / pixelTotal : 1;

  return {
    sizes: row.children.map((child, index) =>
      child.size === undefined || layout.collapsed[index] === true
        ? null
        : fromPixels(layout.sizes[index] ?? 0, child.size.unit, context),
    ),
    weights: row.children.map((child, index) =>
      shares(index)
        ? Math.round((layout.sizes[index] ?? 0) * scale * WEIGHT_PRECISION) / WEIGHT_PRECISION
        : child.weight,
    ),
  };
};

type SnappedLayout = { layout: SplitLayout; snapped: boolean };

/** The snap grid works in shares of 100, so pixels go through it and come back; a snap that breaks a constraint or moves a locked pane is dropped. */
const snapSplit = (
  panes: ReadonlyArray<SplitPane>,
  layout: SplitLayout,
  boundary: number,
  grid: SnapGrid,
): SnappedLayout => {
  const total = layout.sizes.reduce((sum, size) => sum + size, 0);

  if (total <= 0 || layout.collapsed.some(Boolean)) {
    return { layout, snapped: false };
  }

  const decision = decideSnap(
    layout.sizes.map((size) => (size / total) * 100),
    boundary,
    grid,
  );

  if (decision.kind !== "engage") {
    return { layout, snapped: false };
  }

  const sizes = decision.sizes.map((share) => (share / 100) * total);

  const allowed = sizes.every((size, index) => {
    const pane = panes[index];

    const moved = Math.abs(size - (layout.sizes[index] ?? 0)) > SNAP_EPSILON;

    return pane !== undefined && size >= pane.min && size <= pane.max && !(pane.locked && moved);
  });

  return allowed ? { layout: { ...layout, sizes }, snapped: true } : { layout, snapped: false };
};

export { settleSplit, snapSplit };

export type { SplitCommit };
