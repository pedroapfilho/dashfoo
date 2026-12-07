import type { Dashfoo } from "@dashfoo/core";
import { collectTabsets, createNodeId, model, row, tab, tabset } from "@dashfoo/core";

const FIXTURES = ["demo", "worst", "empty", "one", "many"] as const;

type Fixture = (typeof FIXTURES)[number];

const FIXTURE_LABELS: Record<Fixture, string> = {
  demo: "Demo data",
  empty: "Empty",
  many: "40 tabs",
  one: "One",
  worst: "Worst case",
};

const WORST_NAMES = [
  "Aleksandra Wiśniewska-Kowalczyk’s quarterly revenue dashboard",
  "J",
  "Benachrichtigungseinstellungen",
  "Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf",
  "نور الهدى عبد الرحمن",
  "👩🏽‍💻 Priya",
  "王秀英",
  "<script>alert(1)</script> &amp; **bold**",
  "Đặng Thị Ngọc Hân",
  "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
  "   ",
  "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
];

const isFixture = (value: string | null): value is Fixture =>
  FIXTURES.some((fixture) => fixture === value);

const readFixture = (): Fixture => {
  const value = new URLSearchParams(globalThis.location.search).get("data");

  return import.meta.env.DEV && isFixture(value) ? value : "demo";
};

const ACTIVE_FIXTURE = readFixture();

const worstCase = (base: Dashfoo): Dashfoo => {
  const tabsets = collectTabsets(base);
  let next = 0;

  for (const node of tabsets) {
    for (const child of node.children) {
      child.name = WORST_NAMES[next % WORST_NAMES.length] ?? child.name;
      next += 1;
    }
  }

  tabsets
    .at(0)
    ?.children.push(
      ...WORST_NAMES.slice(next).map((name) =>
        tab("activity", name, { id: createNodeId("worst") }),
      ),
    );

  return base;
};

const manyTabs = (): Dashfoo =>
  model(
    row([
      tabset(
        Array.from({ length: 40 }, (_unused, index) =>
          tab("activity", `Report ${index + 1}`, { id: createNodeId("many") }),
        ),
      ),
    ]),
  );

const withFixture = (build: () => Dashfoo): Dashfoo => {
  if (ACTIVE_FIXTURE === "worst") {
    return worstCase(build());
  }

  if (ACTIVE_FIXTURE === "empty") {
    return model(row([]));
  }

  if (ACTIVE_FIXTURE === "one") {
    return model(row([tabset([tab("canvas", "Canvas", { id: createNodeId("one") })])]));
  }

  if (ACTIVE_FIXTURE === "many") {
    return manyTabs();
  }

  return build();
};

export { ACTIVE_FIXTURE, FIXTURE_LABELS, FIXTURES, withFixture };
