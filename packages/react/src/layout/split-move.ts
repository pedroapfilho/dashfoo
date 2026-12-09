import type { SplitLayout, SplitPane } from "@dashfoo/core";
import { resizeSplit } from "@dashfoo/core";
import { floorOf, snapEnabled } from "@dashfoo/core/internal";

import type { SplitMeasure } from "./split-measure";
import { measureSplit } from "./split-measure";
import type { CommitOptions } from "./split-session";
import { commitLayout, sameLayout, snapTo } from "./split-session";

/** A resize that is whole in one go: a key press or a double click, with nothing to show between its start and its end. */
type SplitMove =
  | { /** Layout pixels to the right or down on screen. */ distance: number; type: "step" }
  | { toward: -1 | 1; type: "far" }
  | { type: "equalize" };

/** Layout pixels a pane may be above its minimum and still count as at it. */
const AT_MINIMUM = 0.5;

/** An arrow key ignores the drag threshold: at its minimum a pane collapses, and a collapsed one opens, on the first press. */
const keyboardPanes = (measure: SplitMeasure, boundary: number): Array<SplitPane> =>
  measure.panes.map((pane, index) => {
    const beside = index === boundary || index === boundary + 1;

    const atEdge =
      pane.collapsed || (measure.layout.sizes[index] ?? 0) - floorOf(pane) <= AT_MINIMUM;

    return beside && atEdge ? { ...pane, collapseThreshold: 0 } : pane;
  });

const stepped = (
  measure: SplitMeasure,
  boundary: number,
  distance: number,
  { snap }: CommitOptions,
): SplitLayout => {
  const panes = keyboardPanes(measure, boundary);
  const delta = distance * measure.direction;
  const resized = resizeSplit(panes, measure.layout.sizes, boundary, delta);
  const grid = snapEnabled(snap) ? snap : null;
  const snapped = snapTo(measure, resized, boundary, grid).layout;

  // A step shorter than the snap threshold would be pulled straight back to the line it left.
  return sameLayout(snapped, measure.layout) ? resized : snapped;
};

/** Only the two panes beside the splitter move: nothing is pushed, collapsed or snapped. */
const equalized = (measure: SplitMeasure, boundary: number): SplitLayout => {
  const pair = [boundary, boundary + 1];
  const [before, after] = pair.map((index) => measure.panes[index]);
  const { sizes } = measure.layout;

  if (!before || !after || [before, after].some((pane) => pane.collapsed || pane.locked)) {
    return measure.layout;
  }

  const panes = measure.panes.map((pane, index) =>
    pair.includes(index) ? { ...pane, collapsible: false } : { ...pane, locked: true },
  );

  const delta = ((sizes[boundary + 1] ?? 0) - (sizes[boundary] ?? 0)) / 2;

  return resizeSplit(panes, sizes, boundary, delta);
};

const moved = (
  measure: SplitMeasure,
  boundary: number,
  move: SplitMove,
  options: CommitOptions,
): SplitLayout => {
  if (move.type === "step") {
    return stepped(measure, boundary, move.distance, options);
  }

  // The far end is the limit itself, not the snap line nearest to it.
  return move.type === "far"
    ? resizeSplit(
        measure.panes,
        measure.layout.sizes,
        boundary,
        move.toward * Number.POSITIVE_INFINITY,
      )
    : equalized(measure, boundary);
};

/** Measures, moves and commits in one go: nothing is written to the panes, the model renders the result. */
const moveSplit = (
  group: HTMLElement,
  boundary: number,
  move: SplitMove,
  options: CommitOptions,
): void => {
  const measure = measureSplit(group, options);

  commitLayout(measure, moved(measure, boundary, move, options), options);
};

export { moveSplit };

export type { SplitMove };
