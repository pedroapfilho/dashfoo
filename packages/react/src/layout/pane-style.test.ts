import { row, tab, tabset } from "@dashfoo/core";
import { describe, expect, test } from "vitest";

import { paneSizing } from "./pane-style";

const leaf = (id: string, options: Parameters<typeof tabset>[1] = {}) =>
  tabset([tab(id, id)], { id, ...options });

const none: ReadonlySet<string> = new Set();

describe("paneSizing", () => {
  test("a weighted child grows by its weight from nothing", () => {
    const node = row([leaf("a", { weight: 2 }), leaf("b")]);
    const [a, b] = paneSizing({ collapsedIds: none, gutter: 8, node, tabsetMinSize: 100 });

    expect(a).toMatchObject({ basis: "0px", grow: 2 });
    expect(b).toMatchObject({ basis: "0px", grow: 1 });
  });

  test("a sized child holds its length and does not grow", () => {
    const node = row([leaf("side", { size: "18rem" }), leaf("main")]);
    const [side] = paneSizing({ collapsedIds: none, gutter: 8, node, tabsetMinSize: 100 });

    expect(side).toMatchObject({ basis: "18rem", grow: 0 });
  });

  test("a split of only sized children lets the last one take the slack", () => {
    const node = row([leaf("a", { size: 200 }), leaf("b", { size: 300 })]);
    const vars = paneSizing({ collapsedIds: none, gutter: 0, node, tabsetMinSize: 100 });

    expect(vars.map((pane) => pane.grow)).toEqual([0, 1]);
  });

  test("pixel minimums yield in proportion when the split is too small for them", () => {
    const node = row([leaf("a", { min: 100 }), leaf("b"), leaf("c")]);
    const [a, b] = paneSizing({ collapsedIds: none, gutter: 8, node, tabsetMinSize: 300 });

    expect(a?.min).toBe(`min(100px, calc((100% - 16px) * ${100 / 700}))`);
    expect(b?.min).toBe(`min(300px, calc((100% - 16px) * ${300 / 700}))`);
  });

  test("a relative minimum beside it stops the yield but keeps a pixel minimum", () => {
    const nested = row([leaf("x"), leaf("y")], { orientation: "column" });
    const node = row([leaf("a", { min: "20%" }), leaf("b"), nested]);
    const [a, b, c] = paneSizing({ collapsedIds: none, gutter: 8, node, tabsetMinSize: 300 });

    expect([a?.min, b?.min, c?.min]).toEqual(["20%", "300px", "300px"]);
  });

  test("a collapsed pane's declared size is taken out of the space that yields", () => {
    const node = row([leaf("a"), leaf("b"), leaf("c", { collapsedSize: "2rem" })]);

    const [a] = paneSizing({
      collapsedIds: new Set(["c"]),
      gutter: 8,
      node,
      tabsetMinSize: 300,
    });

    expect(a?.min).toBe("min(300px, calc((100% - 16px - 2rem) * 0.5))");
  });

  test("weights below one are scaled so the row stays filled when a pane hits its limit", () => {
    const node = row([leaf("a", { weight: 0.2 }), leaf("b", { weight: 0.3 })]);
    const vars = paneSizing({ collapsedIds: none, gutter: 0, node, tabsetMinSize: 100 });

    expect(vars.map((pane) => pane.grow)).toEqual([1, 1.5]);
  });

  test("weights far below one still fill the row", () => {
    const node = row([leaf("a", { weight: 1e-7 }), leaf("b", { weight: 1e-7 })]);
    const vars = paneSizing({ collapsedIds: new Set(), gutter: 0, node, tabsetMinSize: 50 });

    expect(vars.map((pane) => pane.grow)).toEqual([1, 1]);
  });

  test("a minimum in a relative unit and a maximum pass through as CSS lengths", () => {
    const node = row([leaf("a", { max: "60%", min: "20%" }), leaf("b")]);
    const [a] = paneSizing({ collapsedIds: none, gutter: 8, node, tabsetMinSize: 300 });

    expect(a).toMatchObject({ max: "60%", min: "20%" });
  });

  test("a collapsed child takes its strip, or its collapsed size, and no minimum", () => {
    const node = row([leaf("a"), leaf("b", { collapsed: true }), leaf("c", { collapsedSize: 48 })]);

    const [, b, c] = paneSizing({
      collapsedIds: new Set(["b", "c"]),
      gutter: 8,
      node,
      tabsetMinSize: 300,
    });

    expect(b).toEqual({
      basis: "auto",
      grow: 0,
      max: undefined,
      min: undefined,
    });

    expect(c?.basis).toBe("48px");
  });
});
