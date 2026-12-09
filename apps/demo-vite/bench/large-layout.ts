const tabsetOf = (id: string, tabs: Array<[component: string, name: string]>, weight = 1) => ({
  children: tabs.map(([component, name]) => ({
    component,
    id: `${id}-${component}`,
    name,
    type: "tab",
  })),
  id,
  selected: 0,
  type: "tabset",
  weight,
});

const columnOf = (id: string, children: Array<object>) => ({
  children,
  id,
  orientation: "column",
  type: "row",
  weight: 1,
});

const EXTRA_COLUMNS = 3;
const EXTRA_ROWS = 3;

/** The overview layout with nine more tabsets beside it, so an action's cost shows how it grows with what it did not touch. */
const LARGE_LAYOUT = JSON.stringify({
  activeTabsetId: "ts-main",
  floats: [],
  global: {},
  layout: {
    children: [
      tabsetOf(
        "ts-main",
        [
          ["canvas", "Canvas"],
          ["detail", "Detail"],
        ],
        2,
      ),
      columnOf("right", [
        tabsetOf("ts-side-top", [
          ["activity", "Activity"],
          ["tasks", "Tasks"],
        ]),
        tabsetOf("ts-side-bottom", [
          ["metrics", "Metrics"],
          ["history", "History"],
          ["reports", "Reports"],
        ]),
      ]),
      ...Array.from({ length: EXTRA_COLUMNS }, (_unused, column) =>
        columnOf(
          `extra-${column}`,
          Array.from({ length: EXTRA_ROWS }, (_alsoUnused, line) =>
            tabsetOf(`extra-${column}-${line}`, [
              ["metrics", `M${column}${line}`],
              ["history", `H${column}${line}`],
              ["reports", `R${column}${line}`],
            ]),
          ),
        ),
      ),
    ],
    id: "root",
    orientation: "row",
    type: "row",
    weight: 1,
  },
  version: 1,
});

export { LARGE_LAYOUT };
