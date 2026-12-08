import type { CDPSession, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const MOVES = 240;

/** Small enough that no tab strip crosses its overflow threshold, which would re-render it on either engine. */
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
  reactCommits: number;
  scriptMs: number;
  styleMs: number;
  styleRecalcs: number;
  taskMs: number;
};

declare global {
  // oxlint-disable-next-line typescript-eslint/consistent-type-definitions -- a global is extended through interface declaration merging
  interface Window {
    benchCommits: number;
    benchFrames: Array<number>;
    benchRecording: boolean;
  }
}

const installProbes = (): void => {
  const bench = window;
  bench.benchCommits = 0;
  bench.benchFrames = [];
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

const dragOnce = async (page: Page, client: CDPSession): Promise<Sample> => {
  const box = await page.locator('[data-dashfoo="splitter"]').first().boundingBox();

  if (!box) {
    throw new Error("splitter has no bounding box");
  }

  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();

  await page.evaluate(() => {
    window.benchCommits = 0;
    window.benchFrames = [];
    window.benchRecording = true;
  });

  const before = await metricsOf(client);

  for (let step = 0; step < MOVES; step++) {
    await page.mouse.move(x + Math.sin((step / MOVES) * Math.PI * 4) * SWING, y);
  }

  const after = await metricsOf(client);

  const probes = await page.evaluate(() => {
    window.benchRecording = false;

    return { commits: window.benchCommits, frames: window.benchFrames };
  });

  await page.mouse.move(x, y);
  await page.mouse.up();

  const delta = (name: string): number => (after[name] ?? 0) - (before[name] ?? 0);

  return {
    frameP95: percentile(probes.frames, 0.95),
    layoutMs: delta("LayoutDuration") * 1000,
    layouts: delta("LayoutCount"),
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

const measure = async (page: Page, heavy: boolean): Promise<Record<string, number>> => {
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "Canvas" })).toBeVisible();

  if (heavy) {
    await page.evaluate(addHeavyContent, HEAVY_NODES);
  }

  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  await client.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });

  await dragOnce(page, client);

  const samples: Array<Sample> = [];

  for (let run = 0; run < RUNS; run++) {
    samples.push(await dragOnce(page, client));
  }

  const pick = (key: keyof Sample): number =>
    Math.round(median(samples.map((sample) => sample[key])) * 100) / 100;

  return {
    frameP95Ms: pick("frameP95"),
    layoutMs: pick("layoutMs"),
    layouts: pick("layouts"),
    pointerMoves: MOVES,
    reactCommits: pick("reactCommits"),
    scriptMs: pick("scriptMs"),
    styleMs: pick("styleMs"),
    styleRecalcs: pick("styleRecalcs"),
    taskMs: pick("taskMs"),
  };
};

test("splitter drag cost", async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(installProbes);

  const light = await measure(page, false);
  const heavy = await measure(page, true);

  console.log(`RESIZE_BENCH ${JSON.stringify({ heavy, light })}`);
  expect(light.layouts).toBeGreaterThan(0);
});
