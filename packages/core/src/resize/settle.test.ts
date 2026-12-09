import { describe, expect, test } from "vitest";

import { row, tab, tabset } from "../model/builders";
import { resolveSnapGrid } from "../snap/snap";

import { fromPixels, toCssLength, toPixels } from "./dimension";
import type { DimensionContext } from "./dimension";
import { settleSplit, snapSplit } from "./settle";
import type { SplitPane } from "./split";

const context: DimensionContext = {
  fontSize: 20,
  rootFontSize: 16,
  size: 1000,
  viewportHeight: 800,
  viewportWidth: 1200,
};

const leaf = (id: string, options: Parameters<typeof tabset>[1] = {}) =>
  tabset([tab(id, id)], { id, ...options });

describe("dimensions", () => {
  test("every unit resolves against its own reference", () => {
    expect(toPixels({ unit: "px", value: 12 }, context)).toBe(12);
    expect(toPixels({ unit: "%", value: 25 }, context)).toBe(250);
    expect(toPixels({ unit: "em", value: 2 }, context)).toBe(40);
    expect(toPixels({ unit: "rem", value: 2 }, context)).toBe(32);
    expect(toPixels({ unit: "vh", value: 50 }, context)).toBe(400);
    expect(toPixels({ unit: "vw", value: 50 }, context)).toBe(600);
  });

  test("pixels convert back into the unit they came from", () => {
    expect(fromPixels(333.333, "%", context)).toEqual({ unit: "%", value: 33.33 });
    expect(fromPixels(48, "rem", context)).toEqual({ unit: "rem", value: 3 });
    expect(toCssLength({ unit: "rem", value: 3 })).toBe("3rem");
  });
});

describe("settleSplit", () => {
  test("weights keep the scale the row already used", () => {
    const node = row([leaf("a"), leaf("b")]);

    expect(settleSplit(node, { collapsed: [false, false], sizes: [600, 400] }, context)).toEqual([
      { weight: 1.2 },
      { weight: 0.8 },
    ]);
  });

  test("a sized child is written back in its own unit and keeps its weight", () => {
    const node = row([leaf("side", { size: "20rem" }), leaf("a", { weight: 3 }), leaf("b")]);

    expect(
      settleSplit(node, { collapsed: [false, false, false], sizes: [400, 300, 300] }, context),
    ).toEqual([{ size: { unit: "rem", value: 25 }, weight: 1 }, { weight: 2 }, { weight: 2 }]);
  });

  test("a collapsed child keeps the weight it expands back to", () => {
    const node = row([leaf("a", { weight: 2 }), leaf("b"), leaf("c", { collapsed: true })]);

    expect(
      settleSplit(node, { collapsed: [false, false, true], sizes: [480, 480, 40] }, context),
    ).toEqual([{ weight: 1.5 }, { weight: 1.5 }, { weight: 1 }]);
  });
});

const pane = (max = Number.POSITIVE_INFINITY): SplitPane => ({
  collapsed: false,
  collapsedSize: 0,
  collapseThreshold: 0,
  collapsible: false,
  locked: false,
  max,
  min: 100,
});

describe("snapSplit", () => {
  const panes = [pane(), pane()];

  const grid = resolveSnapGrid({ divisions: 2, threshold: 4 }, 2);

  test("pulls a boundary near a grid line onto it", () => {
    const result = snapSplit(panes, { collapsed: [false, false], sizes: [480, 520] }, 0, grid);

    expect(result).toEqual({
      layout: { collapsed: [false, false], sizes: [500, 500] },
      snapped: true,
    });
  });

  test("leaves a boundary far from every grid line", () => {
    const layout = { collapsed: [false, false], sizes: [300, 700] };

    expect(snapSplit(panes, layout, 0, grid)).toEqual({ layout, snapped: false });
  });

  test("drops a snap that would move a locked pane", () => {
    const locked = [{ ...pane(), locked: true }, pane()];
    const layout = { collapsed: [false, false], sizes: [480, 520] };

    expect(snapSplit(locked, layout, 0, grid).snapped).toBe(false);
  });

  test("drops a snap that would break a constraint", () => {
    const capped = [pane(490), pane()];
    const layout = { collapsed: [false, false], sizes: [480, 520] };

    expect(snapSplit(capped, layout, 0, grid).snapped).toBe(false);
  });
});
