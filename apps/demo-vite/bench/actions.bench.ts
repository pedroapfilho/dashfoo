import type { CDPSession, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const RUNS = 7;

/** Slows the page's main thread so the cost of an action shows up in its timings, as on a mid-range laptop. */
const CPU_THROTTLE = 4;

/** Elements added to every tab panel in the heavy scenario, the size of a real table or editor. */
const HEAVY_NODES = 3000;

/** Long enough for the renders React defers past the paint, such as a hidden Activity's, to land in the sample. */
const SETTLE_MS = 400;

/** Wide enough that the twelve tabsets of the large layout each show their tabs. */
const VIEWPORT = { height: 1080, width: 1920 };

const PERFORMED_WORK = 1;
const MEMO_COMPONENT = 14;

type Fiber = {
  alternate: Fiber | null;
  child: Fiber | null;
  flags: number;
  memoizedProps: { "data-dashfoo"?: string } | null;
  return: Fiber | null;
  sibling: Fiber | null;
  tag: number;
  type: unknown;
};

type Probes = {
  commits: number;
  paintMs: number;
  panelRenders: number;
  tabsetRenders: number;
};

type Sample = {
  inpMs: number;
  layoutMs: number;
  panelRenders: number;
  reactCommits: number;
  scriptMs: number;
  styleMs: number;
  tabsetRenders: number;
};

declare global {
  // oxlint-disable-next-line typescript-eslint/consistent-type-definitions -- a global is extended through interface declaration merging
  interface Window {
    benchActions: Probes;
    benchArm: (eventType: string) => void;
  }
}

const installProbes = ({ memo, work }: { memo: number; work: number }): void => {
  const bench = window;
  bench.benchActions = { commits: 0, paintMs: -1, panelRenders: 0, tabsetRenders: 0 };

  const rendered = (fiber: Fiber): boolean => {
    const inner = fiber.tag === memo ? fiber.child : fiber;

    return inner !== null && (inner.alternate === null || (inner.flags & work) !== 0);
  };

  /** The walk React DevTools does: a fiber whose children are the previous commit's own was skipped, with everything under it. */
  const count = (fiber: Fiber): void => {
    const { return: parent, type } = fiber;

    if (rendered(fiber)) {
      if (
        typeof type === "object" &&
        type !== null &&
        "displayName" in type &&
        type.displayName === "TabsetRoot"
      ) {
        bench.benchActions.tabsetRenders += 1;
      }

      if (
        typeof parent?.type === "string" &&
        parent.memoizedProps?.["data-dashfoo"] === "tabcontent"
      ) {
        bench.benchActions.panelRenders += 1;
      }
    }

    if (fiber.alternate !== null && fiber.alternate.child === fiber.child) {
      return;
    }

    for (let child = fiber.child; child !== null; child = child.sibling) {
      count(child);
    }
  };

  Object.defineProperty(window, "__REACT_DEVTOOLS_GLOBAL_HOOK__", {
    value: {
      checkDCE: () => {},
      inject: () => 1,
      onCommitFiberRoot: (_renderer: number, root: { current: Fiber }) => {
        bench.benchActions.commits += 1;

        count(root.current);
      },
      onCommitFiberUnmount: () => {},
      onPostCommitFiberRoot: () => {},
      supportsFiber: true,
    },
  });

  /** Resets the counters and times the next `eventType` to the end of the frame that paints its result. */
  bench.benchArm = (eventType) => {
    bench.benchActions = { commits: 0, paintMs: -1, panelRenders: 0, tabsetRenders: 0 };

    window.addEventListener(
      eventType,
      (event) => {
        requestAnimationFrame(() => {
          const channel = new MessageChannel();

          channel.port1.addEventListener("message", () => {
            bench.benchActions.paintMs = performance.now() - event.timeStamp;
          });
          channel.port1.start();
          channel.port2.postMessage(null);
        });
      },
      { capture: true, once: true },
    );
  };
};

const metricsOf = async (client: CDPSession): Promise<Record<string, number>> => {
  const { metrics } = await client.send("Performance.getMetrics");

  return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
};

const median = (values: Array<number>): number => {
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh typed array, numerically; this file sits outside the tsconfigs whose lib has toSorted
  const sorted = Float64Array.from(values).sort();

  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

const addHeavyContent = (count: number): void => {
  for (const panel of document.querySelectorAll('[data-dashfoo="tabcontent"]')) {
    if (panel.querySelector("[data-bench-filler]")) {
      continue;
    }

    const filler = document.createElement("div");
    filler.dataset.benchFiller = "";

    for (let index = 0; index < count; index++) {
      const cell = document.createElement("span");
      cell.textContent = `cell ${index} `;
      filler.append(cell);
    }

    panel.append(filler);
  }
};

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

const STORAGE_KEY = "dashfoo:demo:overview";

type Variant = { heavy: boolean; stored: string | null };

type Scenario = Variant & { client: CDPSession; page: Page };

/** A moved or new panel mounts without the filler, so it is topped up before every sample. */
const prepare = async ({ heavy, page }: Scenario): Promise<void> => {
  if (heavy) {
    await page.evaluate(addHeavyContent, HEAVY_NODES);
  }
};

const sample = async (
  { client, page }: Scenario,
  eventType: string,
  act: () => Promise<void>,
): Promise<Sample> => {
  await page.evaluate((type) => {
    window.benchArm(type);
  }, eventType);

  const before = await metricsOf(client);
  await act();
  await page.waitForFunction(() => window.benchActions.paintMs >= 0);
  await page.waitForTimeout(SETTLE_MS);
  const after = await metricsOf(client);
  const probes = await page.evaluate(() => window.benchActions);

  const delta = (name: string): number => ((after[name] ?? 0) - (before[name] ?? 0)) * 1000;

  return {
    inpMs: probes.paintMs,
    layoutMs: delta("LayoutDuration"),
    panelRenders: probes.panelRenders,
    reactCommits: probes.commits,
    scriptMs: delta("ScriptDuration"),
    styleMs: delta("RecalcStyleDuration"),
    tabsetRenders: probes.tabsetRenders,
  };
};

const centerOf = async (page: Page, selector: string): Promise<{ x: number; y: number }> => {
  const box = await page.locator(selector).first().boundingBox();

  if (!box) {
    throw new Error(`${selector} has no bounding box`);
  }

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const tabNamed = (name: string): string => `[data-dashfoo="tab"]:text-is("${name}")`;

const clickAt = async (page: Page, selector: string): Promise<void> => {
  const { x, y } = await centerOf(page, selector);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
};

/** dnd-kit needs a nudge past its activation threshold, then a second move at the destination so the collision pass settles. */
const dragTab = async (page: Page, name: string, x: number, y: number): Promise<void> => {
  const from = await centerOf(page, tabNamed(name));

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.move(x, y, { steps: 16 });
  await page.mouse.move(x, y, { steps: 4 });
};

const open = async (page: Page, stored: string | null): Promise<void> => {
  await page.goto("/");
  await page.evaluate(
    ([key, value]) => {
      localStorage.clear();

      if (value !== null) {
        localStorage.setItem(key, value);
      }
    },
    [STORAGE_KEY, stored] as const,
  );
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "Canvas" })).toBeVisible();
};

const selectTab = async (scenario: Scenario): Promise<Sample> => {
  const { page } = scenario;
  await prepare(scenario);

  const measured = await sample(scenario, "click", () => clickAt(page, tabNamed("Detail")));
  await clickAt(page, tabNamed("Canvas"));

  return measured;
};

/** Splits the side tabset with a tab from the main one, then merges it back so every sample starts from the same tree. */
const dockTab = async (scenario: Scenario): Promise<Sample> => {
  const { page } = scenario;
  await prepare(scenario);

  const side = await page.locator('[data-tabset-id="ts-side-top"]').boundingBox();

  if (!side) {
    throw new Error("the side tabset has no bounding box");
  }

  await dragTab(page, "Detail", side.x + side.width - 12, side.y + side.height / 2);
  const measured = await sample(scenario, "pointerup", () => page.mouse.up());

  const main = await centerOf(page, '[data-tabset-id="ts-main"] [data-dashfoo="tabcontent"]');
  await dragTab(page, "Detail", main.x, main.y);
  await page.mouse.up();
  await expect(page.locator(tabNamed("Detail"))).toHaveAttribute("aria-selected", "true");

  return measured;
};

/** A close cannot be undone from this page, so each sample reloads and warms the same paths with two selects first. */
const closeTab = async (scenario: Scenario): Promise<Sample> => {
  const { page } = scenario;
  await open(page, scenario.stored);
  await prepare(scenario);
  await clickAt(page, tabNamed("Tasks"));
  await clickAt(page, tabNamed("Activity"));

  return sample(scenario, "click", () => clickAt(page, '[aria-label="Close Tasks"]'));
};

const ACTIONS = { closeTab, dockTab, selectTab };

const measure = async (
  page: Page,
  variant: Variant,
): Promise<Record<string, Record<string, number>>> => {
  await open(page, variant.stored);

  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  await client.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });

  const scenario = { ...variant, client, page };
  const results: Record<string, Record<string, number>> = {};

  for (const [name, act] of Object.entries(ACTIONS)) {
    await act(scenario);

    const samples: Array<Sample> = [];

    for (let run = 0; run < RUNS; run++) {
      samples.push(await act(scenario));
    }

    const pick = (key: keyof Sample): number =>
      Math.round(median(samples.map((entry) => entry[key])) * 100) / 100;

    results[name] = {
      inpMs: pick("inpMs"),
      layoutMs: pick("layoutMs"),
      panelRenders: pick("panelRenders"),
      reactCommits: pick("reactCommits"),
      scriptMs: pick("scriptMs"),
      styleMs: pick("styleMs"),
      tabsetRenders: pick("tabsetRenders"),
    };
  }

  await client.detach();

  return results;
};

test("discrete action cost", async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize(VIEWPORT);
  await page.addInitScript(installProbes, { memo: MEMO_COMPONENT, work: PERFORMED_WORK });

  const light = await measure(page, { heavy: false, stored: null });
  const heavy = await measure(page, { heavy: true, stored: null });
  const large = await measure(page, { heavy: false, stored: LARGE_LAYOUT });

  for (const [name, result] of Object.entries({ heavy, large, light })) {
    console.log(`ACTIONS_BENCH ${name}`);
    console.table(result);
  }

  expect(light.selectTab.tabsetRenders).toBeGreaterThan(0);
});
