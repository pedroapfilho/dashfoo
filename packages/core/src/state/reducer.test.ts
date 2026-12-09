import { describe, expect, test } from "vitest";

import type { Dashfoo, TabNode, TabsetNode } from "../model/schema";

import { actionSchema } from "./actions";
import { reducer } from "./reducer";

const tab = (id: string): TabNode => ({ component: "c", id, name: id, type: "tab" });

const baseModel = (): Dashfoo => ({
  activeTabsetId: "ts1",
  floats: [],
  global: { tabLocation: "top" },
  layout: {
    children: [
      { children: [tab("t1"), tab("t2")], id: "ts1", selected: 0, type: "tabset", weight: 60 },
      { children: [tab("t3")], id: "ts2", selected: 0, type: "tabset", weight: 40 },
    ],
    id: "root",
    orientation: "row",
    type: "row",
    weight: 1,
  },
  version: 1,
});

const attributedModel = (): Dashfoo => ({
  ...baseModel(),
  global: { snap: { divisions: "panels", step: 10 }, tabLocation: "top" },
  layout: {
    children: [
      {
        children: [{ ...tab("t1"), config: { series: [1, 2], symbol: "AAPL" } }, tab("t2")],
        id: "ts1",
        max: { unit: "%", value: 80 },
        min: { unit: "px", value: 120 },
        selected: 0,
        type: "tabset",
        weight: 60,
      },
      { children: [tab("t3")], id: "ts2", selected: 0, type: "tabset", weight: 40 },
    ],
    id: "root",
    orientation: "row",
    snap: { step: 25, threshold: 5 },
    type: "row",
    weight: 1,
  },
});

const tabsetById = (model: Dashfoo, id: string): TabsetNode | undefined =>
  model.layout.children.find((c): c is TabsetNode => c.type === "tabset" && c.id === id);

describe("reducer", () => {
  test("selectTab sets the tabset's selected index", () => {
    const next = reducer(baseModel(), { index: 1, tabsetId: "ts1", type: "selectTab" });

    expect(tabsetById(next, "ts1")?.selected).toBe(1);
  });

  test("selectTab clamps an out-of-range index", () => {
    const next = reducer(baseModel(), { index: 9, tabsetId: "ts1", type: "selectTab" });

    expect(tabsetById(next, "ts1")?.selected).toBe(1);
  });

  test("deleteTab pulls a selected trailing tab back into range", () => {
    const selectedLast = reducer(baseModel(), { index: 1, tabsetId: "ts1", type: "selectTab" });

    const next = reducer(selectedLast, { tabId: "t2", type: "deleteTab" });

    expect(tabsetById(next, "ts1")?.children.map((t) => t.id)).toEqual(["t1"]);
    expect(tabsetById(next, "ts1")?.selected).toBe(0);
  });

  test("setActiveTabset updates activeTabsetId", () => {
    const next = reducer(baseModel(), { tabsetId: "ts2", type: "setActiveTabset" });

    expect(next.activeTabsetId).toBe("ts2");
  });

  test("setActiveTabset ignores an unknown tabset (normalize keeps a valid active)", () => {
    const next = reducer(baseModel(), { tabsetId: "ghost", type: "setActiveTabset" });

    expect(next.activeTabsetId).toBe("ts1");
  });

  test("setMaximizedTabset maximizes and restores", () => {
    const maximized = reducer(baseModel(), { tabsetId: "ts2", type: "setMaximizedTabset" });
    expect(maximized.maximizedTabsetId).toBe("ts2");

    const restored = reducer(maximized, { tabsetId: null, type: "setMaximizedTabset" });
    expect(restored.maximizedTabsetId).toBeUndefined();
  });

  test("renameTab changes a tab's name", () => {
    const next = reducer(baseModel(), { name: "Renamed", tabId: "t2", type: "renameTab" });

    expect(tabsetById(next, "ts1")?.children[1]?.name).toBe("Renamed");
  });

  test("deleteTab removes a tab", () => {
    const next = reducer(baseModel(), { tabId: "t1", type: "deleteTab" });

    expect(tabsetById(next, "ts1")?.children.map((t) => t.id)).toEqual(["t2"]);
  });

  test("deleteTab removing the last tab drops the now-empty tabset", () => {
    const next = reducer(baseModel(), { tabId: "t3", type: "deleteTab" });

    expect(next.layout.children.map((c) => c.id)).toEqual(["ts1"]);
  });

  test("deleteTabset removes the whole tabset", () => {
    const next = reducer(baseModel(), { tabsetId: "ts2", type: "deleteTabset" });

    expect(next.layout.children.map((c) => c.id)).toEqual(["ts1"]);
  });

  test("adjustSplit sets a row's child weights", () => {
    const next = reducer(baseModel(), {
      children: [{ weight: 70 }, { weight: 30 }],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(next.layout.children.map((c) => c.weight)).toEqual([70, 30]);
  });

  test("adjustSplit sets the definite sizes it names and leaves the rest", () => {
    const next = reducer(baseModel(), {
      children: [{ size: { unit: "px", value: 280 }, weight: 1 }, { weight: 1 }],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(next.layout.children.map((c) => c.size)).toEqual([
      { unit: "px", value: 280 },
      undefined,
    ]);
  });

  test("adjustSplit collapses and expands the children it names in the same step", () => {
    const collapsible = reducer(baseModel(), {
      attrs: { collapsible: true },
      nodeId: "ts2",
      type: "updateNodeAttributes",
    });

    const collapsed = reducer(collapsible, {
      children: [{ weight: 3 }, { collapsed: true, weight: 1 }],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(
      collapsed.layout.children.map((c) => [c.weight, tabsetById(collapsed, c.id)?.collapsed]),
    ).toEqual([
      [3, undefined],
      [1, true],
    ]);

    const expanded = reducer(collapsed, {
      children: [{ weight: 1 }, { collapsed: false, weight: 1 }],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(tabsetById(expanded, "ts2")?.collapsed).toBeUndefined();
  });

  test("adjustSplit can collapse one child while it opens the only other expanded one", () => {
    const both = ["ts1", "ts2"].reduce(
      (current, nodeId) =>
        reducer(current, { attrs: { collapsible: true }, nodeId, type: "updateNodeAttributes" }),
      baseModel(),
    );

    const start = reducer(both, { collapsed: true, tabsetId: "ts2", type: "setTabsetCollapsed" });

    const swapped = reducer(start, {
      children: [
        { collapsed: true, weight: 1 },
        { collapsed: false, weight: 1 },
      ],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(["ts1", "ts2"].map((id) => tabsetById(swapped, id)?.collapsed)).toEqual([
      true,
      undefined,
    ]);
  });

  test("adjustSplit does not collapse a child that is not collapsible", () => {
    const next = reducer(baseModel(), {
      children: [{ collapsed: true, weight: 1 }, { weight: 1 }],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(tabsetById(next, "ts1")?.collapsed).toBeUndefined();
  });

  test("adjustSplit ignores extra children past the row's child count", () => {
    const next = reducer(baseModel(), {
      children: [{ weight: 70 }, { weight: 30 }, { weight: 99 }],
      rowId: "root",
      type: "adjustSplit",
    });

    expect(next.layout.children).toHaveLength(2);
    expect(next.layout.children.map((c) => c.weight)).toEqual([70, 30]);
  });

  test("updateNodeAttributes merges attributes into a tabset", () => {
    const next = reducer(baseModel(), {
      attrs: { weight: 80 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    expect(tabsetById(next, "ts1")?.weight).toBe(80);
  });

  test("updateNodeAttributes selects a tab through the tabset's own attributes", () => {
    const next = reducer(baseModel(), {
      attrs: { selected: 1 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    expect(tabsetById(next, "ts1")?.selected).toBe(1);
  });

  test("updateNodeAttributes drops attributes that belong to another node kind", () => {
    const next = reducer(baseModel(), {
      attrs: { orientation: "column", weight: 80 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    const tabset = tabsetById(next, "ts1");
    expect(tabset?.weight).toBe(80);
    expect(tabset).not.toHaveProperty("orientation");
  });

  test("updateNodeAttributes survives the documented actionSchema round trip", () => {
    const parsed = actionSchema.parse({
      attrs: { selected: 2, weight: 30 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    expect(parsed).toStrictEqual({
      attrs: { selected: 2, weight: 30 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    const next = reducer(baseModel(), parsed);
    expect(tabsetById(next, "ts1")?.weight).toBe(30);
    expect(tabsetById(next, "ts1")?.selected).toBe(1);
  });

  test("an attrs payload without a weight leaves the tabset's weight alone", () => {
    const parsed = actionSchema.parse({
      attrs: { selected: 1 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    expect(parsed).toStrictEqual({
      attrs: { selected: 1 },
      nodeId: "ts1",
      type: "updateNodeAttributes",
    });

    expect(tabsetById(reducer(baseModel(), parsed), "ts1")?.weight).toBe(60);
  });

  test("updateGlobalAttributes merges global options", () => {
    const next = reducer(baseModel(), {
      attrs: { tabEnableClose: true },
      type: "updateGlobalAttributes",
    });

    expect(next.global.tabEnableClose).toBe(true);
    expect(next.global.tabLocation).toBe("top");
  });

  test("updateGlobalAttributes sets a global snap config", () => {
    const next = reducer(baseModel(), {
      attrs: { snap: { step: 25, threshold: 5 } },
      type: "updateGlobalAttributes",
    });

    expect(next.global.snap).toEqual({ step: 25, threshold: 5 });
  });

  test("updateNodeAttributes sets a per-row snap config that survives normalize", () => {
    const next = reducer(baseModel(), {
      attrs: { snap: { step: 50 } },
      nodeId: "root",
      type: "updateNodeAttributes",
    });

    expect(next.layout.snap).toEqual({ step: 50 });
    expect(next.layout.children).toHaveLength(2);
  });

  test("does not mutate the input model", () => {
    const input = baseModel();
    reducer(input, { name: "X", tabId: "t1", type: "renameTab" });

    expect(tabsetById(input, "ts1")?.children[0]?.name).toBe("t1");
  });
});

describe("reducer rejects an action rather than losing the node", () => {
  test("moveNode keeps the tab when the target does not resolve", () => {
    const input = baseModel();

    const next = reducer(input, {
      location: "center",
      sourceId: "t1",
      targetId: "ghost",
      type: "moveNode",
    });

    expect(next).toBe(input);
    expect(tabsetById(next, "ts1")?.children.map((child) => child.id)).toEqual(["t1", "t2"]);
  });

  test("moveNode keeps the tab when a split target does not resolve", () => {
    const input = baseModel();

    const next = reducer(input, {
      location: "split-right",
      sourceId: "t1",
      targetId: "ghost",
      type: "moveNode",
    });

    expect(next).toBe(input);
  });

  test("moveTabset keeps the tabset when a split target does not resolve", () => {
    const input = baseModel();

    const next = reducer(input, {
      location: "split-right",
      sourceId: "ts1",
      targetId: "ghost",
      type: "moveTabset",
    });

    expect(next).toBe(input);
    expect(tabsetById(next, "ts1")?.children).toHaveLength(2);
  });

  test("moveTabset keeps the tabset when a center target does not resolve", () => {
    const input = baseModel();

    expect(
      reducer(input, {
        location: "center",
        sourceId: "ts1",
        targetId: "ghost",
        type: "moveTabset",
      }),
    ).toBe(input);
  });
});

describe("reducer reports no change by identity", () => {
  test("selecting the already-selected tab returns the same model", () => {
    const input = baseModel();

    expect(reducer(input, { index: 0, tabsetId: "ts1", type: "selectTab" })).toBe(input);
  });

  test("clamping to the already-selected index returns the same model", () => {
    const selected = reducer(baseModel(), { index: 1, tabsetId: "ts1", type: "selectTab" });

    expect(reducer(selected, { index: 9, tabsetId: "ts1", type: "selectTab" })).toBe(selected);
  });

  test("moveTabset onto itself returns the same model", () => {
    const input = baseModel();

    expect(
      reducer(input, { location: "center", sourceId: "ts1", targetId: "ts1", type: "moveTabset" }),
    ).toBe(input);
  });

  test("an unknown id returns the same model", () => {
    const input = baseModel();

    expect(reducer(input, { tabId: "ghost", type: "deleteTab" })).toBe(input);
    expect(reducer(input, { name: "x", tabId: "ghost", type: "renameTab" })).toBe(input);
    expect(reducer(input, { tabsetId: "ghost", type: "deleteTabset" })).toBe(input);
    expect(reducer(input, { tabsetId: "ghost", type: "setActiveTabset" })).toBe(input);
  });

  test("re-setting an identical attribute returns the same model", () => {
    const input = baseModel();

    expect(reducer(input, { attrs: { tabLocation: "top" }, type: "updateGlobalAttributes" })).toBe(
      input,
    );
    expect(reducer(input, { tabsetId: "ts1", type: "setActiveTabset" })).toBe(input);
    expect(reducer(input, { tabsetId: null, type: "setMaximizedTabset" })).toBe(input);
  });

  test("adjustSplit with the current weights returns the same model", () => {
    const input = baseModel();

    expect(
      reducer(input, {
        children: [{ weight: 60 }, { weight: 40 }],
        rowId: "root",
        type: "adjustSplit",
      }),
    ).toBe(input);
  });

  test("maximizing a float's tabset returns the same model", () => {
    const floated = reducer(baseModel(), { floatId: "f1", tabsetId: "ts2", type: "floatTabset" });

    expect(reducer(floated, { tabsetId: "ts2", type: "setMaximizedTabset" })).toBe(floated);
  });

  test("maximizing an unknown tabset returns the same model", () => {
    const input = baseModel();

    expect(reducer(input, { tabsetId: "ghost", type: "setMaximizedTabset" })).toBe(input);
  });

  test("re-sending identical object-valued node attributes returns the same model", () => {
    const input = attributedModel();

    expect(
      reducer(input, {
        attrs: { max: { unit: "%", value: 80 }, min: { unit: "px", value: 120 } },
        nodeId: "ts1",
        type: "updateNodeAttributes",
      }),
    ).toBe(input);
    expect(
      reducer(input, {
        attrs: { snap: { step: 25, threshold: 5 } },
        nodeId: "root",
        type: "updateNodeAttributes",
      }),
    ).toBe(input);
    expect(
      reducer(input, {
        attrs: { config: { series: [1, 2], symbol: "AAPL" } },
        nodeId: "t1",
        type: "updateNodeAttributes",
      }),
    ).toBe(input);
  });

  test("re-sending an identical global snap returns the same model", () => {
    const input = attributedModel();

    expect(
      reducer(input, {
        attrs: { snap: { divisions: "panels", step: 10 } },
        type: "updateGlobalAttributes",
      }),
    ).toBe(input);
  });

  test("a real edit still returns a new model", () => {
    const input = baseModel();

    expect(reducer(input, { index: 1, tabsetId: "ts1", type: "selectTab" })).not.toBe(input);
  });
});
