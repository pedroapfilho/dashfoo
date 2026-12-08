import { describe, expect, test } from "vitest";

import { normalize } from "./invariants";
import type { Dashfoo, RowNode, TabNode, TabsetNode } from "./schema";

const tab = (id: string): TabNode => ({ component: "c", id, name: id, type: "tab" });

const tabset = (id: string, tabs: Array<TabNode>, extra: Partial<TabsetNode> = {}): TabsetNode => ({
  children: tabs,
  id,
  selected: 0,
  type: "tabset",
  weight: 1,
  ...extra,
});

const row = (id: string, children: RowNode["children"], extra: Partial<RowNode> = {}): RowNode => ({
  children,
  id,
  orientation: "row",
  type: "row",
  weight: 1,
  ...extra,
});

const model = (layout: RowNode, extra: Partial<Dashfoo> = {}): Dashfoo => ({
  floats: [],
  global: {},
  layout,
  version: 1,
  ...extra,
});

describe("normalize", () => {
  test("removes an empty tabset", () => {
    const result = normalize(model(row("root", [tabset("empty", []), tabset("ts1", [tab("t1")])])));

    expect(result.layout.children.map((c) => c.id)).toEqual(["ts1"]);
  });

  test("removes a row left empty after its only tabset is dropped", () => {
    const result = normalize(
      model(row("root", [row("r1", [tabset("empty", [])]), tabset("ts1", [tab("t1")])])),
    );

    expect(result.layout.children.map((c) => c.id)).toEqual(["ts1"]);
  });

  test("simplifies a single-child row, lifting the child and inheriting the row's weight", () => {
    const result = normalize(
      model(
        row("root", [
          row("r1", [tabset("ts1", [tab("t1")])], { weight: 30 }),
          tabset("ts2", [tab("t2")]),
        ]),
      ),
    );

    const lifted = result.layout.children[0];
    expect(result.layout.children.map((c) => c.id)).toEqual(["ts1", "ts2"]);
    expect(lifted?.type).toBe("tabset");
    expect(lifted?.weight).toBe(30);
  });

  test("carries the collapsing row's min and max onto the lifted child", () => {
    const collapsing = row("r1", [tabset("ts1", [tab("t1")])], {
      max: { unit: "px", value: 480 },
      min: { unit: "px", value: 240 },
      weight: 30,
    });

    const result = normalize(model(row("root", [collapsing, tabset("ts2", [tab("t2")])])));

    const lifted = result.layout.children[0];
    expect(lifted?.min).toEqual({ unit: "px", value: 240 });
    expect(lifted?.max).toEqual({ unit: "px", value: 480 });
  });

  test("the lifted child drops the size and resize lock it had inside the collapsing row", () => {
    const survivor = tabset("ts1", [tab("t1")], {
      enableResize: false,
      size: { unit: "px", value: 300 },
    });

    const collapsing = row("r1", [survivor], { orientation: "column" });
    const result = normalize(model(row("root", [collapsing, tabset("ts2", [tab("t2")])])));

    const lifted = result.layout.children[0];
    expect(lifted?.size).toBeUndefined();
    expect(lifted?.enableResize).toBeUndefined();
  });

  test("the lifted child keeps its size and resize lock when the collapsing row ran the same way", () => {
    const survivor = tabset("ts1", [tab("t1")], {
      enableResize: false,
      size: { unit: "px", value: 280 },
    });

    const result = normalize(
      model(row("root", [row("r1", [survivor]), tabset("ts2", [tab("t2")])])),
    );

    expect(result.layout.children[0]).toMatchObject({
      enableResize: false,
      size: { unit: "px", value: 280 },
    });
  });

  test("carries snap onto a lifted row", () => {
    const inner = row("r2", [tabset("ts1", [tab("t1")]), tabset("ts2", [tab("t2")])]);
    const collapsing = row("r1", [inner], { snap: { step: 8, threshold: 12 } });
    const result = normalize(model(row("root", [collapsing, tabset("ts3", [tab("t3")])])));

    const lifted = result.layout.children[0];
    expect(lifted?.type).toBe("row");
    expect(lifted?.type === "row" ? lifted.snap : undefined).toEqual({ step: 8, threshold: 12 });
  });

  test("absorbs a lone nested row into the root, adopting its children and orientation", () => {
    const result = normalize(
      model(
        row("root", [
          row("inner", [tabset("ts1", [tab("t1")]), tabset("ts2", [tab("t2")])], {
            orientation: "column",
          }),
        ]),
      ),
    );

    expect(result.layout.orientation).toBe("column");
    expect(result.layout.children.map((c) => c.id)).toEqual(["ts1", "ts2"]);
  });

  test("reconciles a stale activeTabsetId to the first tabset", () => {
    const result = normalize(
      model(row("root", [tabset("ts1", [tab("t1")])]), { activeTabsetId: "ghost" }),
    );

    expect(result.activeTabsetId).toBe("ts1");
  });

  test("clears maximizedTabsetId when its tabset no longer exists", () => {
    const result = normalize(
      model(row("root", [tabset("ts1", [tab("t1")])]), { maximizedTabsetId: "ghost" }),
    );

    expect(result.maximizedTabsetId).toBeUndefined();
  });

  test("keeps a valid maximizedTabsetId", () => {
    const result = normalize(
      model(row("root", [tabset("ts1", [tab("t1")])]), { maximizedTabsetId: "ts1" }),
    );

    expect(result.maximizedTabsetId).toBe("ts1");
  });

  test("clamps an out-of-range selected index into its strip, in the main layout and floats", () => {
    const result = normalize(
      model(row("root", [tabset("past", [tab("t1"), tab("t2")], { selected: 7 })]), {
        floats: [
          {
            geometry: { height: 1, left: 0, top: 0, width: 1 },
            id: "f1",
            layout: row("frow", [tabset("negative", [tab("t3")], { selected: -3 })]),
            type: "float",
          },
        ],
      }),
    );

    expect(result.layout.children[0]).toMatchObject({ id: "past", selected: 1 });
    expect(result.floats[0]?.layout.children[0]).toMatchObject({ id: "negative", selected: 0 });
  });

  test("keeps an in-range tabset by identity", () => {
    const inRange = tabset("ts1", [tab("t1"), tab("t2")], { selected: 1 });

    expect(normalize(model(row("root", [inRange]))).layout.children[0]).toBe(inRange);
  });

  test("does not mutate the input model", () => {
    const input = model(row("root", [tabset("empty", []), tabset("ts1", [tab("t1")])]));
    normalize(input);

    expect(input.layout.children).toHaveLength(2);
  });
});
