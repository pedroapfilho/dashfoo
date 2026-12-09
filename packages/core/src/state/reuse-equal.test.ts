import { describe, expect, test } from "vitest";

import { model, row, tab, tabset } from "../model/builders";
import { findTabset } from "../model/tree";

import { reducer } from "./reducer";
import { reuseEqual } from "./reuse-equal";

const twoTabsets = () =>
  model(
    row(
      [
        tabset([tab("a", "A", { id: "t1" }), tab("b", "B", { id: "t2" })], { id: "ts1" }),
        tabset([tab("c", "C", { id: "t3" })], { id: "ts2" }),
      ],
      { id: "root" },
    ),
  );

describe("reuseEqual", () => {
  test("returns the previous tree when nothing differs, whatever the key order", () => {
    const previous: { a: number; b: { c: Array<number> }; d?: undefined } = {
      a: 1,
      b: { c: [1, 2] },
      d: undefined,
    };

    // oxlint-disable-next-line perfectionist/sort-objects -- the key order is what is under test
    expect(reuseEqual(previous, { b: { c: [1, 2] }, a: 1 })).toBe(previous);
  });

  test("keeps the subtrees that did not change", () => {
    const previous = { kept: { id: "k", value: 1 }, moved: [{ id: "m" }], touched: { value: 1 } };
    const next = structuredClone(previous);
    next.touched.value = 2;

    const shared = reuseEqual(previous, next);

    expect(shared).toEqual(next);
    expect(shared).not.toBe(previous);
    expect(shared.kept).toBe(previous.kept);
    expect(shared.moved).toBe(previous.moved);
  });

  test("finds a node that moved by its id", () => {
    const previous = { a: [{ id: "x" }, { id: "y" }], b: [] as Array<{ id: string }> };
    const shared = reuseEqual(previous, { a: [{ id: "y" }], b: [{ id: "x" }] });

    expect(shared.a[0]).toBe(previous.a[1]);
    expect(shared.b[0]).toBe(previous.a[0]);
  });

  test("a duplicate id does not stop an unchanged tree from being a no-op", () => {
    const previous = { a: [{ id: "x", name: "one" }], b: [{ id: "x", name: "two" }] };

    expect(reuseEqual(previous, structuredClone(previous))).toBe(previous);
  });

  test("an action keeps the nodes it did not touch", () => {
    const before = twoTabsets();
    const after = reducer(before, { index: 1, tabsetId: "ts1", type: "selectTab" });

    expect(findTabset(after, "ts1")).not.toBe(findTabset(before, "ts1"));
    expect(findTabset(after, "ts1")?.children).toBe(findTabset(before, "ts1")?.children);
    expect(findTabset(after, "ts2")).toBe(findTabset(before, "ts2"));
    expect(after.global).toBe(before.global);
  });

  test("a tab moved to another tabset is still the same tab", () => {
    const before = twoTabsets();

    const after = reducer(before, {
      location: "center",
      sourceId: "t1",
      targetId: "ts2",
      type: "moveNode",
    });

    expect(findTabset(after, "ts2")?.children).toContain(findTabset(before, "ts1")?.children[0]);
    expect(findTabset(after, "ts1")?.children[0]).toBe(findTabset(before, "ts1")?.children[1]);
  });
});
