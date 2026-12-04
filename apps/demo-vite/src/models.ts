import type { Dashfoo } from "@dashfoo/core";
import { findTabset, model, row, tab, tabset } from "@dashfoo/core";
import type { ResponsiveOptions } from "@dashfoo/react";

import { withFixture } from "./fixtures";

const overviewModel = (): Dashfoo =>
  withFixture(() =>
    model(
      row(
        [
          tabset([tab("canvas", "Canvas"), tab("detail", "Detail")], {
            id: "ts-main",
            weight: 2,
          }),
          row(
            [
              tabset([tab("activity", "Activity"), tab("tasks", "Tasks")], {
                id: "ts-side-top",
                weight: 1,
              }),
              tabset(
                [tab("metrics", "Metrics"), tab("history", "History"), tab("reports", "Reports")],
                { collapsible: true, id: "ts-side-bottom", weight: 1 },
              ),
            ],
            { id: "right", orientation: "column", weight: 1 },
          ),
        ],
        { id: "root" },
      ),
      { activeTabsetId: "ts-main" },
    ),
  );

const dockingModel = (): Dashfoo =>
  withFixture(() =>
    model(
      row(
        [
          tabset([tab("canvas", "Canvas"), tab("detail", "Detail"), tab("notes", "Notes")], {
            id: "a",
            min: 180,
            weight: 1,
          }),
          tabset([tab("activity", "Activity"), tab("tasks", "Tasks")], {
            id: "b",
            weight: 1,
          }),
        ],
        { id: "root" },
      ),
      { activeTabsetId: "a" },
    ),
  );

/** The docking layout with a collapsible right sidebar and IDE-style "recent" tab selection. */
const rawModel = (): Dashfoo => {
  const raw = dockingModel();
  const sidebar = findTabset(raw, "b");

  if (sidebar) {
    sidebar.collapsible = true;
  }

  raw.global.tabSetSelectOnRemove = "recent";

  return raw;
};

const playgroundModel = (): Dashfoo =>
  withFixture(() =>
    model(
      row(
        [
          tabset([tab("canvas", "Canvas"), tab("detail", "Detail")], {
            id: "left",
            weight: 1,
          }),
          tabset([tab("metrics", "Metrics"), tab("tasks", "Tasks")], {
            id: "right",
            weight: 1,
          }),
        ],
        { id: "root" },
      ),
      { activeTabsetId: "left" },
    ),
  );

/** Every demo page stacks at the same width. */
/** Two layouts in one drag group: their tab ids (the component keys) must not overlap. */
const windowsModels = () => ({
  main: withFixture(() =>
    model(row([tabset([tab("canvas", "Canvas"), tab("detail", "Detail"), tab("notes", "Notes")])])),
  ),
  side: withFixture(() =>
    model(
      row([
        tabset([tab("activity", "Activity"), tab("tasks", "Tasks")]),
        tabset([tab("metrics", "Metrics")]),
      ]),
    ),
  ),
});

const COMPACT: ResponsiveOptions = { maxWidth: 720 };

export { COMPACT, dockingModel, overviewModel, playgroundModel, rawModel, windowsModels };
