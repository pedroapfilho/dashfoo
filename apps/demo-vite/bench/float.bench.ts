import type { CDPSession, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const MOVES = 240;
const SWING = 40;
const RUNS = 7;

/** Slows the page's main thread so the cost of a frame shows up in frame time, as on a mid-range laptop. */
const CPU_THROTTLE = 4;

/** Elements added to every visible tab panel in the heavy scenario, the size of a real table or editor. */
const HEAVY_NODES = 3000;

type Sample = {
  frameP95: number;
  layoutMs: number;
  layouts: number;
  observerCalls: number;
  reactCommits: number;
  scriptMs: number;
  styleMs: number;
  styleRecalcs: number;
  taskMs: number;
};

type Scenario = "move" | "resize";

declare global {
  // oxlint-disable-next-line typescript-eslint/consistent-type-definitions -- a global is extended through interface declaration merging
  interface Window {
    benchCommits: number;
    benchFrames: Array<number>;
    benchObserverCalls: number;
    benchRecording: boolean;
  }
}

const installProbes = (): void => {
  const bench = window;
  bench.benchCommits = 0;
  bench.benchFrames = [];
  bench.benchObserverCalls = 0;
  bench.benchRecording = false;

  Object.defineProperty(window, "__REACT_DEVTOOLS_GLOBAL_HOOK__", {
    value: {
      checkDCE: () => {},
      inject: () => 1,
      onCommitFiberRoot: () => {
        bench.benchCommits += 1;
      },
      onCommitFiberUnmount: () => {},
      onPostCommitFiberRoot: () => {},
      supportsFiber: true,
    },
  });

  const NativeResizeObserver = window.ResizeObserver;

  window.ResizeObserver = class extends NativeResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      super((entries, observer) => {
        bench.benchObserverCalls += 1;
        callback(entries, observer);
      });
    }
  };

  let last = performance.now();

  const tick = (now: number): void => {
    if (bench.benchRecording) {
      bench.benchFrames.push(now - last);
    }

    last = now;
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
};

const metricsOf = async (client: CDPSession): Promise<Record<string, number>> => {
  const { metrics } = await client.send("Performance.getMetrics");

  return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
};

const percentile = (values: Array<number>, share: number): number => {
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh typed array, numerically; this file sits outside the tsconfigs whose lib has toSorted
  const sorted = Float64Array.from(values).sort();

  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
};

const median = (values: Array<number>): number => percentile(values, 0.5);

const GRAB: Record<Scenario, string> = {
  move: '[data-dashfoo="float-grip"]',
  resize: '[data-dashfoo="float-resize"][data-edge="se"]',
};

const dragOnce = async (page: Page, client: CDPSession, scenario: Scenario): Promise<Sample> => {
  const box = await page.locator(GRAB[scenario]).boundingBox();

  if (!box) {
    throw new Error(`${scenario} grab point has no bounding box`);
  }

  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();

  await page.evaluate(() => {
    window.benchCommits = 0;
    window.benchFrames = [];
    window.benchObserverCalls = 0;
    window.benchRecording = true;
  });

  const before = await metricsOf(client);

  for (let step = 0; step < MOVES; step++) {
    const phase = (step / MOVES) * Math.PI * 4;

    await page.mouse.move(x + Math.sin(phase) * SWING, y + Math.cos(phase) * SWING - SWING);
  }

  const after = await metricsOf(client);

  const probes = await page.evaluate(() => {
    window.benchRecording = false;

    return {
      commits: window.benchCommits,
      frames: window.benchFrames,
      observerCalls: window.benchObserverCalls,
    };
  });

  await page.mouse.move(x, y);
  await page.mouse.up();

  const delta = (name: string): number => (after[name] ?? 0) - (before[name] ?? 0);

  return {
    frameP95: percentile(probes.frames, 0.95),
    layoutMs: delta("LayoutDuration") * 1000,
    layouts: delta("LayoutCount"),
    observerCalls: probes.observerCalls,
    reactCommits: probes.commits,
    scriptMs: delta("ScriptDuration") * 1000,
    styleMs: delta("RecalcStyleDuration") * 1000,
    styleRecalcs: delta("RecalcStyleCount"),
    taskMs: delta("TaskDuration") * 1000,
  };
};

const addHeavyContent = (count: number): void => {
  for (const panel of document.querySelectorAll('[data-dashfoo="tabcontent"]')) {
    const filler = document.createElement("div");

    for (let index = 0; index < count; index++) {
      const cell = document.createElement("span");
      cell.textContent = `cell ${index} `;
      filler.append(cell);
    }

    panel.append(filler);
  }
};

const measure = async (
  page: Page,
  scenario: Scenario,
  heavy: boolean,
): Promise<Record<string, number>> => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.reload();
  await expect(page.getByRole("tab", { name: "Canvas" })).toBeVisible();
  await page.getByLabel("Float panel").first().click();

  const float = page.locator('[data-dashfoo="float"]');
  await expect(float).toBeVisible();
  await float.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map(async (animation) => animation.finished));
  });

  if (heavy) {
    await page.evaluate(addHeavyContent, HEAVY_NODES);
  }

  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  await client.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });

  await dragOnce(page, client, scenario);

  const samples: Array<Sample> = [];

  for (let run = 0; run < RUNS; run++) {
    samples.push(await dragOnce(page, client, scenario));
  }

  const pick = (key: keyof Sample): number =>
    Math.round(median(samples.map((sample) => sample[key])) * 100) / 100;

  return {
    frameP95Ms: pick("frameP95"),
    layoutMs: pick("layoutMs"),
    layouts: pick("layouts"),
    observerCalls: pick("observerCalls"),
    pointerMoves: MOVES,
    reactCommits: pick("reactCommits"),
    scriptMs: pick("scriptMs"),
    styleMs: pick("styleMs"),
    styleRecalcs: pick("styleRecalcs"),
    taskMs: pick("taskMs"),
  };
};

for (const scenario of ["move", "resize"] as const) {
  test(`float ${scenario} cost`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.addInitScript(installProbes);

    const light = await measure(page, scenario, false);
    const heavy = await measure(page, scenario, true);

    console.log(`FLOAT_BENCH ${JSON.stringify({ heavy, light, scenario })}`);
    expect(light.styleRecalcs).toBeGreaterThan(0);
  });
}
