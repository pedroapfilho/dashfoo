import { AxeBuilder } from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

type Box = { height: number; width: number; x: number; y: number };

const pane = (page: Page, id: string): Locator =>
  page.locator(`[data-dashfoo="pane"][data-node-id="${id}"]`);

const splitterAfter = (page: Page, id: string): Locator =>
  page.locator(`[data-dashfoo="pane"][data-node-id="${id}"] + [data-dashfoo="splitter"]`);

const tabsetOf = (page: Page, id: string): Locator => page.locator(`[data-tabset-id="${id}"]`);

const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error("element has no bounding box");
  }

  return box;
};

const widthOf = async (locator: Locator): Promise<number> => {
  const box = await boxOf(locator);

  return box.width;
};

const heightOf = async (locator: Locator): Promise<number> => {
  const box = await boxOf(locator);

  return box.height;
};

const leftOf = async (locator: Locator): Promise<number> => {
  const box = await boxOf(locator);

  return box.x;
};

const centerOf = (box: Box): { x: number; y: number } => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

const dragBy = async (page: Page, from: { x: number; y: number }, dx: number, dy: number) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
  await page.mouse.up();
};

const dragSplitterBy = async (page: Page, splitter: Locator, dx: number, dy = 0) => {
  await dragBy(page, centerOf(await boxOf(splitter)), dx, dy);
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ height: 900, width: 1500 });
  await page.goto("/sizing");
  await expect(page.getByRole("tab", { name: "Explorer" })).toBeVisible();
});

test("@smoke sizes declared on the model are the sizes painted", async ({ page }) => {
  const rem = await page.evaluate(() =>
    Number(getComputedStyle(document.documentElement).fontSize.replace("px", "")),
  );

  expect(await widthOf(pane(page, "sidebar"))).toBeCloseTo(240, 0);
  expect(await widthOf(pane(page, "inspector"))).toBeCloseTo(18 * rem, 0);

  const column = await heightOf(page.locator('[data-row-id="center"]'));

  expect(await heightOf(pane(page, "panel"))).toBeCloseTo(column * 0.3, 0);
});

test("a pixel size holds while the window resizes and the weighted pane takes the change", async ({
  page,
}) => {
  const before = await widthOf(pane(page, "center"));

  await page.setViewportSize({ height: 900, width: 1300 });

  await expect.poll(() => widthOf(pane(page, "center"))).toBeLessThan(before - 150);
  expect(await widthOf(pane(page, "sidebar"))).toBeCloseTo(240, 0);
});

test("@smoke a drag resizes the pane and stops at its maximum", async ({ page }) => {
  await dragSplitterBy(page, splitterAfter(page, "sidebar"), 60);
  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(300, 0);

  await dragSplitterBy(page, splitterAfter(page, "sidebar"), 600);
  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(420, 0);
});

test("a drag reports live sizes and leaves no live override behind", async ({ page }) => {
  const from = centerOf(await boxOf(splitterAfter(page, "sidebar")));

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y, { steps: 8 });

  await expect(page.getByTestId("resize-readout")).toContainText("root: 280px");
  await expect(page.locator('[data-row-id="root"]')).toHaveAttribute("data-dashfoo-resizing");

  await page.mouse.up();

  await expect(page.locator('[data-row-id="root"]')).not.toHaveAttribute("data-dashfoo-resizing");

  expect(
    await pane(page, "sidebar").evaluate((element) => element.style.getPropertyValue("flex-basis")),
  ).toBe("");
  expect(await widthOf(pane(page, "sidebar"))).toBeCloseTo(280, 0);
});

test("dragging past the minimum collapses the pane and dragging back expands it", async ({
  page,
}) => {
  const from = centerOf(await boxOf(splitterAfter(page, "sidebar")));

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 230, from.y, { steps: 12 });

  await expect(tabsetOf(page, "sidebar")).toHaveAttribute("data-collapsed", "row");

  await page.mouse.move(from.x, from.y, { steps: 12 });

  await expect(tabsetOf(page, "sidebar")).not.toHaveAttribute("data-collapsed");

  await page.mouse.move(from.x - 230, from.y, { steps: 12 });
  await expect(tabsetOf(page, "sidebar")).toHaveAttribute("data-collapsed", "row");

  const dragged = await widthOf(pane(page, "center"));

  await page.mouse.up();

  await expect(tabsetOf(page, "sidebar")).toHaveAttribute("data-collapsed", "row");
  expect(await widthOf(pane(page, "sidebar"))).toBeLessThan(80);
  expect(await widthOf(pane(page, "center"))).toBeCloseTo(dragged, 0);
});

test("@smoke the keyboard resizes, reaches both limits and toggles collapse", async ({ page }) => {
  const splitter = splitterAfter(page, "sidebar");

  await splitter.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeGreaterThan(260);

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(420, 0);

  await page.keyboard.press("Enter");
  await expect(tabsetOf(page, "sidebar")).toHaveAttribute("data-collapsed", "row");

  await page.keyboard.press("Enter");
  await expect(tabsetOf(page, "sidebar")).not.toHaveAttribute("data-collapsed");
  await expect(splitter).toBeFocused();
});

test("the focused splitter reports the measured share of its pane", async ({ page }) => {
  const splitter = splitterAfter(page, "sidebar");
  const row = await widthOf(page.locator('[data-row-id="root"]'));

  await splitter.focus();

  const now = Number(await splitter.getAttribute("aria-valuenow"));

  expect(Math.abs(now - (240 / row) * 100)).toBeLessThan(2);

  await page.keyboard.press("ArrowRight");

  await expect
    .poll(async () => Number(await splitter.getAttribute("aria-valuenow")))
    .toBeGreaterThan(now);
});

test("@smoke pixel minimums yield in a column too short for them", async ({ page }) => {
  // Below its breakpoint the docking demo stacks its two tabsets, neither collapsible, in one column.
  await page.setViewportSize({ height: 600, width: 600 });
  await page.goto("/docking");
  await expect(page.getByRole("tab", { name: "Canvas" })).toBeVisible();
  await expect(page.locator('[data-row-id="root"]')).toHaveAttribute("data-orientation", "column");

  await page.locator('[data-dashfoo="layout"]').evaluate((layout) => {
    layout.style.setProperty("height", "380px");
    layout.style.setProperty("flex", "none");
  });

  const column = await heightOf(page.locator('[data-row-id="root"]'));
  const first = await heightOf(pane(page, "a"));
  const second = await heightOf(pane(page, "b"));

  expect(column).toBeLessThan(500);
  expect(first + second).toBeLessThanOrEqual(column);
  expect(first / second).toBeCloseTo(180 / 320, 1);
});

test("a double click shares the space of the two panes evenly", async ({ page }) => {
  await splitterAfter(page, "main").dblclick();

  await expect
    .poll(async () =>
      Math.abs((await heightOf(pane(page, "main"))) - (await heightOf(pane(page, "panel")))),
    )
    .toBeLessThan(2);
});

test("a splitter beside a locked pane is disabled", async ({ page }) => {
  const splitter = splitterAfter(page, "center");
  const before = await widthOf(pane(page, "inspector"));

  await expect(splitter).toHaveAttribute("data-disabled");
  await expect(splitter).toHaveAttribute("aria-disabled", "true");

  await dragSplitterBy(page, splitter, -80);

  expect(await widthOf(pane(page, "inspector"))).toBeCloseTo(before, 0);
});

test("a press where two splitters meet resizes both splits", async ({ page }) => {
  const vertical = await boxOf(splitterAfter(page, "sidebar"));
  const horizontal = await boxOf(splitterAfter(page, "main"));
  const width = await widthOf(pane(page, "sidebar"));
  const height = await heightOf(pane(page, "main"));

  await dragBy(
    page,
    { x: vertical.x + vertical.width - 2, y: horizontal.y + horizontal.height / 2 },
    50,
    -40,
  );

  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(width + 50, 0);
  await expect.poll(() => heightOf(pane(page, "main"))).toBeCloseTo(height - 40, 0);
});

test("the splitter preview moves only the splitter until release", async ({ page }) => {
  await page.getByRole("button", { name: "Preview the splitter" }).click();

  const splitter = splitterAfter(page, "sidebar");
  const start = await boxOf(splitter);
  const from = centerOf(start);

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y, { steps: 8 });

  await expect.poll(() => leftOf(splitter)).toBeCloseTo(start.x + 50, 0);
  expect(await widthOf(pane(page, "sidebar"))).toBeCloseTo(240, 0);

  await page.mouse.up();

  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(290, 0);
});

test("right to left, a drag toward the pane's far edge still grows it", async ({ page }) => {
  await page.getByRole("button", { name: "Right to left" }).click();

  const sidebar = await boxOf(pane(page, "sidebar"));
  const center = await boxOf(pane(page, "center"));

  expect(sidebar.x).toBeGreaterThan(center.x);

  await dragSplitterBy(page, splitterAfter(page, "sidebar"), -50);
  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(290, 0);

  await splitterAfter(page, "sidebar").focus();
  await page.keyboard.press("End");
  await expect.poll(() => widthOf(pane(page, "sidebar"))).toBeCloseTo(420, 0);

  // Home takes the pane before the splitter to its smallest, which for a collapsible one is collapsed.
  await page.keyboard.press("Home");
  await expect(tabsetOf(page, "sidebar")).toHaveAttribute("data-collapsed", "row");
});

test("@smoke the splitters are named window splitters and the page has no axe violations", async ({
  page,
}) => {
  const splitter = splitterAfter(page, "sidebar");

  await expect(splitter).toHaveRole("separator");
  await expect(splitter).toHaveAccessibleName("Resize Explorer");
  await expect(splitter).toHaveAttribute("aria-orientation", "vertical");
  await expect(splitter).toHaveAttribute(
    "aria-controls",
    (await pane(page, "sidebar").getAttribute("id")) ?? "",
  );
  expect(Number.isInteger(Number(await splitter.getAttribute("aria-valuenow")))).toBe(true);

  const accessibility = await new AxeBuilder({ page })
    .include('[data-dashfoo="layout"]')
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();

  expect(accessibility.violations).toEqual([]);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("the splitter's hit area grows", async ({ page }) => {
    const hit = await splitterAfter(page, "sidebar").evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--dashfoo-splitter-hit").trim(),
    );

    expect(hit).toBe("20px");
  });
});
