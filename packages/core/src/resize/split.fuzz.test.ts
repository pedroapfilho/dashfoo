import { describe, expect, test } from "vitest";

import type { SplitLayout, SplitPane } from "./split";
import { resizeSplit } from "./split";

const TOLERANCE = 1e-6;
const MODULUS = 2 ** 32;

/** A linear congruential generator: the cases are random but the same on every run, so a failure replays. */
const generator = (seed: number): (() => number) => {
  let state = seed;

  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % MODULUS;

    return state / MODULUS;
  };
};

type Case = { boundary: number; delta: number; panes: Array<SplitPane>; sizes: Array<number> };

const randomPane = (roll: () => number): { pane: SplitPane; size: number } => {
  const collapsible = roll() < 0.4;
  const collapsed = collapsible && roll() < 0.3;
  const collapsedSize = Math.floor(roll() * 40);
  const min = collapsedSize + Math.floor(roll() * 200);
  const max = roll() < 0.3 ? min + Math.floor(roll() * 400) : Number.POSITIVE_INFINITY;

  return {
    pane: {
      collapsed,
      collapsedSize,
      collapseThreshold: roll() < 0.2 ? 0 : Math.floor(roll() * 120),
      collapsible,
      locked: roll() < 0.15,
      max,
      min,
    },
    size: collapsed ? collapsedSize : min + Math.floor(roll() * Math.min(600, max - min + 1)),
  };
};

const randomCase = (roll: () => number): Case => {
  const drawn = Array.from({ length: 2 + Math.floor(roll() * 4) }, () => randomPane(roll));
  const far = roll() < 0.1 ? Number.POSITIVE_INFINITY : Math.floor(roll() * 1500);

  return {
    boundary: Math.floor(roll() * (drawn.length - 1)),
    delta: roll() < 0.5 ? far : -far,
    panes: drawn.map(({ pane }) => pane),
    sizes: drawn.map(({ size }) => size),
  };
};

const total = (sizes: ReadonlyArray<number>): number => sizes.reduce((sum, size) => sum + size, 0);

const brokenLimit = (
  pane: SplitPane,
  before: number,
  after: number,
  collapsed: boolean,
): boolean => {
  if (pane.locked) {
    return after !== before || collapsed !== pane.collapsed;
  }

  if (collapsed) {
    return Math.abs(after - (pane.collapsed ? before : pane.collapsedSize)) > TOLERANCE;
  }

  return after < pane.min - TOLERANCE || after > pane.max + TOLERANCE;
};

const breaksLimits = ({ panes, sizes }: Case, result: SplitLayout): boolean =>
  panes.some((pane, index) => {
    const collapsed = result.collapsed[index] === true;

    return (
      (collapsed !== pane.collapsed && !pane.collapsible) ||
      brokenLimit(pane, sizes[index] ?? 0, result.sizes[index] ?? 0, collapsed)
    );
  });

const movesTheWrongWay = ({ boundary, delta, sizes }: Case, result: SplitLayout): boolean =>
  sizes.some((size, index) => {
    const change = (result.sizes[index] ?? 0) - size;
    const grows = delta > 0 ? index <= boundary : index > boundary;

    return (grows ? change : -change) < -TOLERANCE;
  });

const overshoots = ({ boundary, delta, panes, sizes }: Case, result: SplitLayout): boolean => {
  const position = (layout: ReadonlyArray<number>): number => total(layout.slice(0, boundary + 1));
  const flipped = result.collapsed.some((value, index) => value !== panes[index]?.collapsed);

  return (
    !flipped && Math.abs(position(result.sizes) - position(sizes)) > Math.abs(delta) + TOLERANCE
  );
};

describe("resizeSplit holds its invariants on random splits", () => {
  const roll = generator(20_261_208);
  const cases = Array.from({ length: 20_000 }, () => randomCase(roll));

  const failing = (broken: (input: Case, result: SplitLayout) => boolean): Array<Case> =>
    cases.filter((input) =>
      broken(input, resizeSplit(input.panes, input.sizes, input.boundary, input.delta)),
    );

  test("the space the panes share never changes", () => {
    expect(
      failing(({ sizes }, result) => Math.abs(total(result.sizes) - total(sizes)) > TOLERANCE),
    ).toEqual([]);
  });

  test("no pane leaves its limits, moves while locked, or collapses without being collapsible", () => {
    expect(failing(breaksLimits)).toEqual([]);
  });

  test("space only moves across the boundary, toward the side the pointer went", () => {
    expect(failing(movesTheWrongWay)).toEqual([]);
  });

  test("the boundary never travels further than it was asked to, unless a pane flips", () => {
    expect(failing(overshoots)).toEqual([]);
  });
});
