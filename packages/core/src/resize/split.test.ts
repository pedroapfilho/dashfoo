import { describe, expect, test } from "vitest";

import type { SplitPane } from "./split";
import { collapseToFit, resizeSplit, yieldMinimums } from "./split";

const pane = (overrides: Partial<SplitPane> = {}): SplitPane => ({
  collapsed: false,
  collapsedSize: 0,
  collapseThreshold: 0,
  collapsible: false,
  locked: false,
  max: Number.POSITIVE_INFINITY,
  min: 100,
  ...overrides,
});

const total = (sizes: Array<number>): number => sizes.reduce((sum, size) => sum + size, 0);

describe("resizeSplit", () => {
  test("moves space across the boundary and keeps the total", () => {
    const { sizes } = resizeSplit([pane(), pane()], [400, 600], 0, 50);

    expect(sizes).toEqual([450, 550]);
  });

  test("stops at a minimum", () => {
    const { sizes } = resizeSplit([pane(), pane()], [400, 600], 0, -900);

    expect(sizes).toEqual([100, 900]);
  });

  test("a pane squeezed under its collapsed size stays as it is", () => {
    const squeezed = pane({ collapsedSize: 160, collapseThreshold: 20, collapsible: true });

    expect(resizeSplit([pane(), squeezed], [400, 140], 0, 80)).toEqual({
      collapsed: [false, false],
      sizes: [400, 140],
    });
  });

  test("a pane sitting on its strip collapses without changing size", () => {
    const sidebar = pane({ collapsedSize: 32, collapseThreshold: 24, collapsible: true, min: 0 });

    expect(resizeSplit([pane(), sidebar], [768, 32], 0, 10).collapsed).toEqual([false, false]);
    expect(resizeSplit([pane(), sidebar], [768, 32], 0, Number.POSITIVE_INFINITY)).toEqual({
      collapsed: [false, true],
      sizes: [768, 32],
    });
  });

  test("a pane with no minimum still collapses to its strip", () => {
    const sidebar = pane({ collapsedSize: 32, collapsible: true, min: 0 });

    expect(resizeSplit([pane(), sidebar], [500, 300], 0, 400)).toEqual({
      collapsed: [false, true],
      sizes: [768, 32],
    });
  });

  test("a pane with no minimum is never shown smaller than its strip", () => {
    const sidebar = pane({ collapsedSize: 32, collapsible: true, min: 0 });

    expect(resizeSplit([pane({ max: 780 }), sidebar], [500, 300], 0, 268).sizes).toEqual([768, 32]);
    expect(resizeSplit([pane({ max: 780 }), sidebar], [500, 300], 0, 400)).toEqual({
      collapsed: [false, true],
      sizes: [768, 32],
    });
  });

  test("a maximum on the growing side does not stop a collapse that fits", () => {
    const panes = [
      pane({ max: 330 }),
      pane({ collapsedSize: 80, collapseThreshold: 80, collapsible: true }),
    ];

    expect(resizeSplit(panes, [200, 200], 0, Number.POSITIVE_INFINITY)).toEqual({
      collapsed: [false, true],
      sizes: [320, 80],
    });
  });

  test("stops at a maximum without pushing past it", () => {
    const { sizes } = resizeSplit([pane({ max: 450 }), pane()], [400, 600], 0, 300);

    expect(sizes).toEqual([450, 550]);
  });

  test("pushes through a pane at its minimum into the next one", () => {
    const { sizes } = resizeSplit([pane(), pane(), pane()], [300, 150, 550], 0, 200);

    expect(sizes).toEqual([500, 100, 400]);
    expect(total(sizes)).toBe(1000);
  });

  test("grows the next pane back when the nearest is at its maximum", () => {
    const { sizes } = resizeSplit([pane(), pane({ max: 300 }), pane()], [300, 250, 450], 1, 200);

    expect(sizes).toEqual([450, 300, 250]);
  });

  test("a locked pane is neither shrunk nor grown, and space passes through it", () => {
    const { sizes } = resizeSplit(
      [pane(), pane({ locked: true }), pane()],
      [300, 200, 500],
      0,
      100,
    );

    expect(sizes).toEqual([400, 200, 400]);
  });

  test("collapses a collapsible pane dragged past its threshold", () => {
    const panes = [pane(), pane({ collapsedSize: 30, collapseThreshold: 35, collapsible: true })];

    expect(resizeSplit(panes, [700, 300], 0, 230)).toEqual({
      collapsed: [false, false],
      sizes: [900, 100],
    });

    expect(resizeSplit(panes, [700, 300], 0, 240)).toEqual({
      collapsed: [false, true],
      sizes: [970, 30],
    });
  });

  test("a pane that cannot collapse stays at its minimum however far the drag goes", () => {
    const { collapsed, sizes } = resizeSplit([pane(), pane()], [700, 300], 0, 5000);

    expect(sizes).toEqual([900, 100]);
    expect(collapsed).toEqual([false, false]);
  });

  test("expands a collapsed pane to its minimum once dragged past the threshold", () => {
    const panes = [
      pane(),
      pane({ collapsed: true, collapsedSize: 30, collapseThreshold: 35, collapsible: true }),
    ];

    expect(resizeSplit(panes, [970, 30], 0, -20).collapsed).toEqual([false, true]);

    expect(resizeSplit(panes, [970, 30], 0, -40)).toEqual({
      collapsed: [false, false],
      sizes: [900, 100],
    });
  });

  test("no travel opens nothing, even with a threshold of zero", () => {
    const panes = [
      pane(),
      pane({ collapsed: true, collapsedSize: 50, collapsible: true, min: 200 }),
    ];

    expect(resizeSplit(panes, [950, 50], 0, 0)).toEqual({
      collapsed: [false, true],
      sizes: [950, 50],
    });
  });

  test("an infinite delta takes the boundary as far as the panes allow", () => {
    const { sizes } = resizeSplit(
      [pane(), pane(), pane()],
      [300, 300, 400],
      0,
      Number.NEGATIVE_INFINITY,
    );

    expect(sizes).toEqual([100, 500, 400]);
  });

  test("returns the layout untouched when nothing can move", () => {
    const start = [100, 900];

    expect(resizeSplit([pane(), pane()], start, 0, -50).sizes).toEqual(start);
    expect(resizeSplit([pane(), pane()], start, 0, 0).sizes).toEqual(start);
  });
});

describe("yieldMinimums", () => {
  test("keeps minimums that fit", () => {
    expect(yieldMinimums([100, 200], 400)).toEqual([100, 200]);
  });

  test("scales minimums a split is too small for", () => {
    expect(yieldMinimums([100, 300], 200)).toEqual([50, 150]);
  });
});

const fitPane = (id: string, eligible: boolean) => ({
  collapsed: false,
  eligible,
  header: 30,
  id,
  minimum: 300,
});

describe("collapseToFit", () => {
  test("collapses nothing when the minimums fit", () => {
    expect(collapseToFit([fitPane("a", true), fitPane("b", true)], 600).size).toBe(0);
  });

  test("collapses eligible panes last first until the rest fit", () => {
    const panes = [fitPane("a", true), fitPane("b", false), fitPane("c", true)];

    expect([...collapseToFit(panes, 700)]).toEqual(["c"]);
    expect([...collapseToFit(panes, 400)]).toEqual(["c", "a"]);
  });

  test("always leaves one pane expanded", () => {
    expect([...collapseToFit([fitPane("a", true), fitPane("b", true)], 10)]).toEqual(["b"]);
  });
});
