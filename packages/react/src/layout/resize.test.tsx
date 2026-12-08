import type { Action, Dashfoo } from "@dashfoo/core";
import { model, row, tab, tabset } from "@dashfoo/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Ref } from "react";
import { createRef } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, assert, beforeEach, describe, expect, test, vi } from "vitest";

import type { DashfooHandle, DashfooLayoutCommonProps } from "./dashfoo-layout";
import { DashfooLayout } from "./dashfoo-layout";
import type { SplitResizeEvent } from "./split-session";

const SPLITTER = 8;

/** jsdom lays nothing out, so each pane reports the width its node id is given here. */
const widths = new Map<string, number>();

const widthOf = (element: Element): number => {
  if (!(element instanceof HTMLElement)) {
    return 0;
  }

  if (element.dataset.dashfoo === "pane") {
    return widths.get(element.dataset.nodeId ?? "") ?? 0;
  }

  if (element.dataset.dashfoo === "splitter") {
    return SPLITTER;
  }

  return [...element.children].reduce((sum, child) => sum + widthOf(child), 0);
};

beforeEach(() => {
  widths.clear();

  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function offsetWidth(
    this: HTMLElement,
  ) {
    return widthOf(this);
  });

  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function getBoundingClientRect(this: HTMLElement) {
      return new DOMRect(0, 0, widthOf(this), 100);
    },
  );

  Object.assign(HTMLElement.prototype, {
    hasPointerCapture: (): boolean => false,
    releasePointerCapture: (): void => {},
    setPointerCapture: (): void => {},
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const leaf = (id: string, options: Parameters<typeof tabset>[1] = {}) =>
  tabset([tab(id, id.toUpperCase())], { id, ...options });

const twoPanes = (
  a: Parameters<typeof tabset>[1] = {},
  b: Parameters<typeof tabset>[1] = {},
): Dashfoo => model(row([leaf("a", a), leaf("b", b)], { id: "root" }));

const components = { a: () => <div>A</div>, b: () => <div>B</div>, c: () => <div>C</div> };

const renderLayout = (
  defaultModel: Dashfoo,
  props: Partial<DashfooLayoutCommonProps> & { ref?: Ref<DashfooHandle> } = {},
) => {
  const actions: Array<Action> = [];

  const view = render(
    <DashfooLayout
      components={components}
      defaultModel={defaultModel}
      onModelChange={(_next, action) => {
        if (action) {
          actions.push(action);
        }
      }}
      {...props}
    />,
  );

  return { actions, ...view };
};

const splitter = (): HTMLElement => screen.getByRole("separator");

const pane = (id: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(
    `[data-dashfoo="pane"][data-node-id="${id}"]`,
  );

  assert(element, `pane ${id} is not rendered`);

  return element;
};

const nextFrame = (): Promise<number> =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

const drag = (from: number, to: number, release = true): void => {
  fireEvent.pointerDown(splitter(), { button: 0, clientX: from, pointerId: 1 });
  fireEvent.pointerMove(splitter(), { buttons: 1, clientX: to, pointerId: 1 });

  if (release) {
    fireEvent.pointerUp(splitter(), { clientX: to, pointerId: 1 });
  }
};

describe("sizes render from the model", () => {
  test("the server markup already carries every pane's size", () => {
    const html = renderToString(
      <DashfooLayout
        components={components}
        defaultModel={twoPanes({ size: "18rem" }, { weight: 3 })}
      />,
    );

    expect(html).toContain("--dashfoo-pane-basis:18rem");
    expect(html).toContain("--dashfoo-pane-grow:3");
    expect(html).toContain('data-orientation="row"');
  });
});

describe("the splitter is a window splitter", () => {
  test("reports the pane before it", () => {
    renderLayout(twoPanes({ weight: 3 }, { weight: 2 }));

    expect(splitter()).toHaveAttribute("aria-orientation", "vertical");
    expect(splitter()).toHaveAttribute("aria-valuenow", "60");
    expect(splitter()).toHaveAttribute("aria-valuemin", "0");
    expect(splitter()).toHaveAttribute("aria-valuemax", "100");
    expect(splitter()).toHaveAttribute("aria-controls", pane("a").id);
    expect(splitter()).toHaveAttribute("tabindex", "0");
  });

  test("a splitter beside a pane that cannot resize is disabled and out of the tab order", () => {
    renderLayout(twoPanes({ enableResize: false }));

    expect(splitter()).toHaveAttribute("aria-disabled", "true");
    expect(splitter()).toHaveAttribute("data-disabled");
    expect(splitter()).not.toHaveAttribute("tabindex");
  });
});

describe("keyboard resizing", () => {
  beforeEach(() => {
    widths.set("a", 400).set("b", 600);
  });

  test("an arrow moves the boundary a step and commits once", () => {
    const { actions } = renderLayout(twoPanes());

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });

    expect(actions).toEqual([
      { children: [{ weight: 0.9008 }, { weight: 1.0992 }], rowId: "root", type: "adjustSplit" },
    ]);
  });

  test("an arrow of the other axis does nothing", () => {
    const { actions } = renderLayout(twoPanes());

    fireEvent.keyDown(splitter(), { key: "ArrowDown" });

    expect(actions).toEqual([]);
  });

  test("an arrow collapses a pane that is at its minimum, whatever the drag threshold", () => {
    const { actions } = renderLayout(twoPanes({ collapsible: true, min: 400 }));

    fireEvent.keyDown(splitter(), { key: "ArrowLeft" });

    expect(actions).toMatchObject([{ children: [{ collapsed: true }, {}], type: "adjustSplit" }]);
  });

  test("an arrow opens a collapsed pane to its minimum", () => {
    widths.set("a", 40).set("b", 960);

    const { actions } = renderLayout(twoPanes({ collapsed: true, collapsible: true, min: 300 }));

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });

    expect(actions).toMatchObject([{ children: [{ collapsed: false }, {}], type: "adjustSplit" }]);
  });

  test("an arrow leaves a snap line even when its step is shorter than the snap threshold", () => {
    widths.set("a", 500).set("b", 500);

    const { actions } = renderLayout(twoPanes(), { snap: { divisions: 2, threshold: 8 } });

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });

    expect(actions).toHaveLength(1);
  });

  test("F6 moves focus to the next splitter of the split and wraps", () => {
    widths.set("a", 300).set("b", 300).set("c", 400);
    renderLayout(model(row([leaf("a"), leaf("b"), leaf("c")], { id: "root" })));

    const [first, second] = screen.getAllByRole("separator");
    assert(first && second);

    first.focus();
    fireEvent.keyDown(first, { key: "F6" });

    expect(second).toHaveFocus();

    fireEvent.keyDown(second, { key: "F6" });

    expect(first).toHaveFocus();
  });

  test("Home and End take the boundary to the minimums", () => {
    const { actions } = renderLayout(twoPanes({ min: 100 }, { min: 200 }));

    fireEvent.keyDown(splitter(), { key: "Home" });
    fireEvent.keyDown(splitter(), { key: "End" });

    expect(actions).toMatchObject([
      { children: [{ weight: 0.2 }, { weight: 1.8 }] },
      { children: [{ weight: 1.6 }, { weight: 0.4 }] },
    ]);
  });

  test("Enter collapses and expands the pane the splitter controls", () => {
    const { actions } = renderLayout(twoPanes({ collapsible: true }));

    fireEvent.keyDown(splitter(), { key: "Enter" });
    fireEvent.keyDown(splitter(), { key: "Enter" });

    expect(actions).toEqual([
      { collapsed: true, tabsetId: "a", type: "setTabsetCollapsed" },
      { collapsed: false, tabsetId: "a", type: "setTabsetCollapsed" },
    ]);
  });

  test("Enter leaves the pane after the splitter alone", () => {
    const { actions } = renderLayout(twoPanes({}, { collapsible: true }));

    fireEvent.keyDown(splitter(), { key: "Enter" });

    expect(actions).toEqual([]);
  });

  test("the focused splitter reports its measured position and limits", () => {
    renderLayout(twoPanes({ max: 800, min: 100, size: 400 }));

    expect(splitter()).toHaveAttribute("aria-valuenow", "50");

    fireEvent.focus(splitter());

    expect(splitter()).toHaveAttribute("aria-valuenow", "40");
    expect(splitter()).toHaveAttribute("aria-valuemin", "10");
    expect(splitter()).toHaveAttribute("aria-valuemax", "68");
    expect(splitter()).toHaveAccessibleName("Resize A");

    fireEvent.blur(splitter());

    expect(splitter()).toHaveAttribute("aria-valuenow", "50");
    expect(splitter()).toHaveAttribute("aria-valuemin", "0");
    expect(splitter()).toHaveAttribute("aria-valuemax", "100");
  });

  test("a locked layout ignores the keys", () => {
    const { actions } = renderLayout(twoPanes(), { resizableSplits: false });

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });

    expect(actions).toEqual([]);
  });
});

describe("pointer resizing", () => {
  beforeEach(() => {
    widths.set("a", 400).set("b", 600);
  });

  test("a drag writes sizes to the panes and changes the model only on release", () => {
    const { actions } = renderLayout(twoPanes());

    drag(400, 500, false);
    fireEvent.pointerMove(splitter(), { buttons: 1, clientX: 520, pointerId: 1 });
    fireEvent.pointerUp(splitter(), { clientX: 550, pointerId: 1 });

    expect(actions).toEqual([
      { children: [{ weight: 1.1 }, { weight: 0.9 }], rowId: "root", type: "adjustSplit" },
    ]);
    expect(pane("a").style.getPropertyValue("flex-grow")).toBe("");
    expect(
      Number(pane("a").style.getPropertyValue("--dashfoo-pane-grow")) /
        Number(pane("b").style.getPropertyValue("--dashfoo-pane-grow")),
    ).toBeCloseTo(1.1 / 0.9);
  });

  test("the live sizes sit on the panes' own flex while the drag lasts", async () => {
    const resizes: Array<SplitResizeEvent> = [];

    const { actions } = renderLayout(twoPanes(), {
      onResize: (event) => {
        resizes.push(event);
      },
    });

    drag(400, 450, false);
    await nextFrame();

    expect(pane("a").style.getPropertyValue("flex-grow")).toBe("450");
    expect(pane("b").style.getPropertyValue("flex-grow")).toBe("550");
    expect(actions).toEqual([]);

    fireEvent.pointerUp(splitter(), { clientX: 450, pointerId: 1 });

    expect(resizes.at(-1)).toEqual({
      boundary: 0,
      collapsed: [false, false],
      rowId: "root",
      sizes: [450, 550],
    });
    expect(actions).toHaveLength(1);
  });

  test("a cancelled drag keeps what the last frame showed", () => {
    const { actions } = renderLayout(twoPanes());

    drag(400, 550, false);
    fireEvent.pointerCancel(splitter(), { pointerId: 1 });

    expect(actions).toEqual([
      { children: [{ weight: 1.1 }, { weight: 0.9 }], rowId: "root", type: "adjustSplit" },
    ]);
    expect(pane("a").style.getPropertyValue("flex-grow")).toBe("");
  });

  test("a move with no button held ends the drag where it was, its release was missed", () => {
    const { actions } = renderLayout(twoPanes());

    drag(400, 550, false);
    fireEvent.pointerMove(splitter(), { buttons: 0, clientX: 700, pointerId: 1 });
    fireEvent.pointerMove(splitter(), { buttons: 1, clientX: 800, pointerId: 1 });

    expect(actions).toEqual([
      { children: [{ weight: 1.1 }, { weight: 0.9 }], rowId: "root", type: "adjustSplit" },
    ]);
  });

  test("past a limit the splitter says which way the pointer overshot", async () => {
    renderLayout(twoPanes({ min: 300 }));

    drag(400, 200, false);
    await nextFrame();

    expect(splitter()).toHaveAttribute("data-dashfoo-limit", "left");

    fireEvent.pointerUp(splitter(), { clientX: 200, pointerId: 1 });

    expect(splitter()).not.toHaveAttribute("data-dashfoo-limit");
  });

  test("a pane removed in the middle of a drag drops the drag instead of committing it", async () => {
    widths.set("a", 300).set("b", 300).set("c", 400);

    const handle = createRef<DashfooHandle>();

    const { actions } = renderLayout(
      model(row([leaf("a"), leaf("b"), leaf("c")], { id: "root" })),
      { ref: handle },
    );

    const [first] = screen.getAllByRole("separator");
    assert(first);

    fireEvent.pointerDown(first, { button: 0, clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(first, { buttons: 1, clientX: 400, pointerId: 1 });
    await nextFrame();

    act(() => {
      handle.current?.closeTabset("a");
    });

    expect(pane("b").style.getPropertyValue("flex-grow")).toBe("");
    expect(pane("b").parentElement).not.toHaveAttribute("data-dashfoo-resizing");

    fireEvent.pointerUp(first, { clientX: 400, pointerId: 1 });

    expect(actions).toEqual([{ tabsetId: "a", type: "deleteTabset" }]);

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });

    expect(actions).toHaveLength(2);
  });

  test("a split already being dragged takes no second gesture", () => {
    widths.set("a", 300).set("b", 300).set("c", 400);

    const { actions } = renderLayout(model(row([leaf("a"), leaf("b"), leaf("c")], { id: "root" })));

    const [first, second] = screen.getAllByRole("separator");
    assert(first && second);

    fireEvent.pointerDown(first, { button: 0, clientX: 300, pointerId: 1 });
    fireEvent.keyDown(second, { key: "ArrowRight" });

    expect(actions).toEqual([]);

    fireEvent.pointerUp(first, { clientX: 300, pointerId: 1 });
  });

  test("a press beside a snap line commits nothing without a move", () => {
    widths.set("a", 490).set("b", 510);

    const { actions } = renderLayout(twoPanes(), { snap: { divisions: 2, threshold: 4 } });

    drag(490, 490);

    expect(actions).toEqual([]);
  });

  test("a double click beside a locked pane does nothing", () => {
    widths.set("a", 200).set("b", 300).set("c", 500);

    const { actions } = renderLayout(
      model(row([leaf("a"), leaf("b", { enableResize: false }), leaf("c")], { id: "root" })),
    );

    const [first] = screen.getAllByRole("separator");

    assert(first, "the first splitter is not rendered");
    fireEvent.doubleClick(first);

    expect(actions).toEqual([]);
  });

  test("a press without a move commits nothing", () => {
    const { actions } = renderLayout(twoPanes());

    drag(400, 400);

    expect(actions).toEqual([]);
  });

  test("the splitter is measured once a gesture settles, not while it runs", () => {
    renderLayout(twoPanes({ weight: 3 }, { weight: 1 }));

    fireEvent.pointerDown(splitter(), { button: 0, clientX: 400, pointerId: 1 });

    expect(splitter()).toHaveAttribute("aria-valuenow", "75");

    fireEvent.pointerUp(splitter(), { clientX: 400, pointerId: 1 });

    expect(splitter()).toHaveAttribute("aria-valuenow", "40");
  });

  test("a press that loses its capture still leaves the splitter measured", () => {
    renderLayout(twoPanes({ weight: 3 }, { weight: 1 }));

    fireEvent.pointerDown(splitter(), { button: 0, clientX: 400, pointerId: 1 });
    fireEvent.lostPointerCapture(splitter(), { pointerId: 1 });

    expect(splitter()).toHaveAttribute("aria-valuenow", "40");
  });

  test("a sized pane is committed in its own unit and the weights stay", () => {
    const { actions } = renderLayout(twoPanes({ size: 400 }));

    drag(400, 460);

    expect(actions).toEqual([
      {
        children: [{ size: { unit: "px", value: 460 }, weight: 1 }, { weight: 1 }],
        rowId: "root",
        type: "adjustSplit",
      },
    ]);
  });

  test("dragging a collapsible pane past its minimum collapses it", () => {
    const { actions } = renderLayout(twoPanes({}, { collapsible: true, min: 200 }));

    drag(400, 950);

    expect(actions).toEqual([
      {
        children: [{ weight: 1 }, { collapsed: true, weight: 1 }],
        rowId: "root",
        type: "adjustSplit",
      },
    ]);
  });

  test("a drag that collapses a pane keeps the sizes it was released at", () => {
    widths.set("a", 300).set("b", 300).set("c", 400);

    const { actions } = renderLayout(
      model(
        row([leaf("a"), leaf("b", { collapsible: true, min: 200 }), leaf("c")], { id: "root" }),
      ),
    );

    const [first] = screen.getAllByRole("separator");

    assert(first, "the first splitter is not rendered");
    fireEvent.pointerDown(first, { button: 0, clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(first, { buttons: 1, clientX: 650, pointerId: 1 });
    fireEvent.pointerUp(first, { clientX: 650, pointerId: 1 });

    expect(actions).toEqual([
      {
        children: [{ weight: 1.3 }, { collapsed: true, weight: 1 }, { weight: 0.7 }],
        rowId: "root",
        type: "adjustSplit",
      },
    ]);
  });

  test("a double click moves only the two panes beside the splitter", () => {
    widths.set("a", 200).set("b", 300).set("c", 500);

    const { actions } = renderLayout(
      model(row([leaf("a"), leaf("b", { min: 280 }), leaf("c")], { id: "root" })),
    );

    const [first] = screen.getAllByRole("separator");

    assert(first, "the first splitter is not rendered");
    fireEvent.doubleClick(first);

    expect(actions).toEqual([
      {
        children: [{ weight: 0.66 }, { weight: 0.84 }, { weight: 1.5 }],
        rowId: "root",
        type: "adjustSplit",
      },
    ]);
  });

  test("a double click beside a collapsed pane does nothing", () => {
    const { actions } = renderLayout(twoPanes({}, { collapsed: true, collapsible: true }));

    fireEvent.doubleClick(splitter());

    expect(actions).toEqual([]);
  });

  test("the splitter preview moves only the splitter until release", async () => {
    const { actions } = renderLayout(twoPanes(), { resizePreview: "splitter" });

    drag(400, 480, false);
    await nextFrame();

    expect(splitter().style.getPropertyValue("--dashfoo-splitter-offset")).toBe("80px");
    expect(pane("a").style.getPropertyValue("flex-grow")).toBe("");

    fireEvent.pointerUp(splitter(), { clientX: 480, pointerId: 1 });

    expect(splitter().style.getPropertyValue("--dashfoo-splitter-offset")).toBe("");
    expect(actions).toEqual([
      { children: [{ weight: 0.96 }, { weight: 1.04 }], rowId: "root", type: "adjustSplit" },
    ]);
  });

  test("a double click shares the space of the two panes evenly", () => {
    const { actions } = renderLayout(twoPanes({ weight: 2 }, { weight: 3 }));

    fireEvent.doubleClick(splitter());

    expect(actions).toEqual([
      { children: [{ weight: 2.5 }, { weight: 2.5 }], rowId: "root", type: "adjustSplit" },
    ]);
  });
});
