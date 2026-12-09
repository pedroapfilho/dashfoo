import type { CDPSession, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const MOVES = 240;

/** Moves are sent on the clock and never awaited: an awaited move waits for the page, so a slow frame would slow the input down instead of showing up as a long frame. */
const MOVE_INTERVAL_MS = 8;
const RUNS = 7;

/** Slows the page's main thread so the cost of a frame shows up in frame time, as on a mid-range laptop. */
const CPU_THROTTLE = 4;

/** A frame that took longer than one and a half 60 Hz frames missed a refresh. */
const LONG_FRAME_MS = 25;

/** Elements added to every visible tab panel in the heavy scenario, the size of a real table or editor. */
const HEAVY_NODES = 3000;

type Sample = {
  frameP95: number;
  layoutMs: number;
  layouts: number;
  longFrames: number;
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
    benchTrail: { shown: number; trailing: number } | null;
  }
}

const installProbes = (): void => {
  const bench = window;
  bench.benchCommits = 0;
  bench.benchFrames = [];
  bench.benchRecording = false;
  bench.benchTrail = null;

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

  /** Counts the frames whose highlight is somewhere other than the zone the library resolved. Reading the box forces layout, so this runs in its own drag. */
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- the init script is serialized into the page, so nothing outside it exists there
  const sampleTrail = (trail: { shown: number; trailing: number }): void => {
    const indicator = document.querySelector<HTMLElement>(
      '[data-dashfoo="dock-indicator"]:not([data-idle])',
    );

    if (!indicator) {
      return;
    }

    const box = indicator.getBoundingClientRect();

    const target = (name: string): number =>
      Number(indicator.style.getPropertyValue(`--dashfoo-dock-${name}`).replace("px", ""));

    const settled =
      Math.abs(box.left - target("left")) < 0.5 &&
      Math.abs(box.top - target("top")) < 0.5 &&
      Math.abs(box.width - target("width")) < 0.5 &&
      Math.abs(box.height - target("height")) < 0.5;

    trail.shown += 1;
    trail.trailing += settled ? 0 : 1;
  };

  let last = performance.now();

  const tick = (now: number): void => {
    if (bench.benchRecording) {
      bench.benchFrames.push(now - last);
    }

    if (bench.benchTrail) {
      sampleTrail(bench.benchTrail);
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

const sleepUntil = async (time: number): Promise<void> => {
  const wait = time - performance.now();

  if (wait > 0) {
    await new Promise((resolve) => {
      setTimeout(resolve, wait);
    });
  }
};

const tabLabels = (page: Page): Promise<Array<string>> =>
  page.locator('[data-dashfoo="tab-item"]').allTextContents();

/** The Canvas tab swept over both tabsets, their strips and every dock zone, then cancelled so each run starts from the same layout. */
const sweep = async <Result>(
  page: Page,
  client: CDPSession,
  record: (moves: () => Promise<void>) => Promise<Result>,
): Promise<Result> => {
  const tab = await page.getByRole("tab", { name: "Canvas" }).boundingBox();
  const area = await page.locator('[data-dashfoo="layout"]').first().boundingBox();

  if (!tab || !area) {
    throw new Error("missing tab or layout bounding box");
  }

  const labels = await tabLabels(page);
  const startX = tab.x + tab.width / 2;
  const startY = tab.y + tab.height / 2;
  const centerX = area.x + area.width / 2;
  const centerY = area.y + area.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 8, startY + 8);
  await page.mouse.move(centerX, centerY, { steps: 4 });
  await expect(page.locator('[data-dashfoo="drag-preview"]')).toBeVisible();

  const moves = async (): Promise<void> => {
    const sent: Array<Promise<unknown>> = [];
    const start = performance.now();

    for (let step = 0; step < MOVES; step++) {
      await sleepUntil(start + step * MOVE_INTERVAL_MS);

      const turn = (step / MOVES) * Math.PI * 2;

      sent.push(
        client.send("Input.dispatchMouseEvent", {
          button: "left",
          buttons: 1,
          type: "mouseMoved",
          x: centerX + Math.sin(turn * 2) * area.width * 0.46,
          y: centerY + Math.sin(turn * 3) * area.height * 0.46,
        }),
      );
    }

    await Promise.all(sent);
  };

  const result = await record(moves);

  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator('[data-dashfoo="drag-preview"]')).toBeHidden();
  expect(await tabLabels(page)).toEqual(labels);

  return result;
};

const dragOnce = (page: Page, client: CDPSession): Promise<Sample> =>
  sweep(page, client, async (moves) => {
    await page.evaluate(() => {
      window.benchCommits = 0;
      window.benchFrames = [];
      window.benchRecording = true;
    });

    const before = await metricsOf(client);
    await moves();
    const after = await metricsOf(client);

    const probes = await page.evaluate(() => {
      window.benchRecording = false;

      return { commits: window.benchCommits, frames: window.benchFrames };
    });

    const delta = (name: string): number => (after[name] ?? 0) - (before[name] ?? 0);

    return {
      frameP95: percentile(probes.frames, 0.95),
      layoutMs: delta("LayoutDuration") * 1000,
      layouts: delta("LayoutCount"),
      longFrames: probes.frames.filter((frame) => frame > LONG_FRAME_MS).length,
      reactCommits: probes.commits,
      scriptMs: delta("ScriptDuration") * 1000,
      styleMs: delta("RecalcStyleDuration") * 1000,
      styleRecalcs: delta("RecalcStyleCount"),
      taskMs: delta("TaskDuration") * 1000,
    };
  });

/** The share of frames, in percent, where the visible highlight had not reached its zone yet. */
const trailingShare = (page: Page, client: CDPSession): Promise<number> =>
  sweep(page, client, async (moves) => {
    await page.evaluate(() => {
      window.benchTrail = { shown: 0, trailing: 0 };
    });

    await moves();

    const trail = await page.evaluate(() => {
      const counted = window.benchTrail;
      window.benchTrail = null;

      return counted;
    });

    return trail && trail.shown > 0 ? Math.round((trail.trailing / trail.shown) * 100) : 0;
  });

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
  { heavy, overlay }: { heavy: boolean; overlay: boolean },
): Promise<Record<string, number>> => {
  await page.goto("/docking");
  await expect(page.getByRole("tab", { name: "Canvas" })).toBeVisible();

  if (!overlay) {
    await page.getByRole("button", { name: "Drop zones" }).click();
  }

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

  const highlightTrailingPct = await trailingShare(page, client);

  await client.detach();

  const pick = (key: keyof Sample): number =>
    Math.round(median(samples.map((sample) => sample[key])) * 100) / 100;

  return {
    frameP95Ms: pick("frameP95"),
    highlightTrailingPct,
    layoutMs: pick("layoutMs"),
    layouts: pick("layouts"),
    longFrames: pick("longFrames"),
    pointerMoves: MOVES,
    reactCommits: pick("reactCommits"),
    scriptMs: pick("scriptMs"),
    styleMs: pick("styleMs"),
    styleRecalcs: pick("styleRecalcs"),
    taskMs: pick("taskMs"),
  };
};

test("tab drag cost", async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(installProbes);

  const results = {
    heavyOverlayOff: await measure(page, { heavy: true, overlay: false }),
    heavyOverlayOn: await measure(page, { heavy: true, overlay: true }),
    overlayOff: await measure(page, { heavy: false, overlay: false }),
    overlayOn: await measure(page, { heavy: false, overlay: true }),
  };

  console.log(`TAB_DRAG_BENCH ${JSON.stringify(results)}`);
  expect(results.overlayOn.reactCommits).toBeGreaterThan(0);
  expect(results.overlayOn.highlightTrailingPct).toBeLessThan(5);
});
