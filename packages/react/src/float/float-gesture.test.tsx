import type { Dashfoo } from "@dashfoo/core";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { DashfooLayout } from "../layout/dashfoo-layout";

const components = { chart: () => <div>CHART</div> };

const tabset = (id: string, tabId: string) => ({
  children: [{ component: "chart", id: tabId, name: "Chart", type: "tab" as const }],
  id,
  selected: 0,
  type: "tabset" as const,
  weight: 100,
});

const model = (): Dashfoo => ({
  activeTabsetId: "ts1",
  floats: [
    {
      geometry: { height: 300, left: 40, top: 40, width: 400 },
      id: "f1",
      layout: {
        children: [tabset("f1-ts", "t2")],
        id: "f1-row",
        orientation: "row",
        type: "row",
        weight: 1,
      },
      type: "float",
    },
  ],
  global: {},
  layout: {
    children: [tabset("ts1", "t1")],
    id: "root",
    orientation: "row",
    type: "row",
    weight: 1,
  },
  version: 1,
});

/** jsdom lays nothing out: the panel gets a screen rect and an 800 by 600 overlay to be clamped to. */
const grab = (rect: DOMRect): HTMLElement => {
  const panel = document.querySelector<HTMLElement>('[data-dashfoo="float"]')!;
  const overlay = panel.parentElement!;

  vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(rect);
  Object.defineProperty(panel, "offsetParent", { configurable: true, value: overlay });
  Object.defineProperty(overlay, "clientWidth", { configurable: true, value: 800 });
  Object.defineProperty(overlay, "clientHeight", { configurable: true, value: 600 });

  panel.setPointerCapture = () => {};

  panel.releasePointerCapture = () => {};

  panel.hasPointerCapture = () => true;

  return panel;
};

afterEach(() => {
  vi.restoreAllMocks();
});

test("a move translates the panel and leaves the rendered geometry alone until release", () => {
  render(<DashfooLayout components={components} defaultModel={model()} floatable />);

  const panel = grab(new DOMRect(40, 40, 400, 300));
  const titleBar = panel.querySelector('[data-dashfoo="float-titlebar"]')!;
  const startLeft = panel.style.getPropertyValue("--dashfoo-float-left");

  fireEvent.pointerDown(titleBar, { buttons: 1, clientX: 0, clientY: 0, pointerId: 1 });
  fireEvent.pointerMove(panel, { buttons: 1, clientX: 40, clientY: 30, pointerId: 1 });

  expect(panel.style.translate).toBe("40px 30px");
  expect(panel.style.getPropertyValue("--dashfoo-float-left")).toBe(startLeft);

  fireEvent.pointerUp(panel, { clientX: 40, clientY: 30, pointerId: 1 });

  expect(panel.style.translate).toBe("");
  expect(panel.style.willChange).toBe("");
  expect(panel.style.getPropertyValue("--dashfoo-float-left")).toBe("80px");
  expect(panel.style.getPropertyValue("--dashfoo-float-top")).toBe("70px");
});

test("a controlled host that keeps the old geometry gets the float back where it was", () => {
  render(
    <DashfooLayout components={components} floatable model={model()} onModelChange={() => {}} />,
  );

  const panel = grab(new DOMRect(40, 40, 400, 300));
  const titleBar = panel.querySelector('[data-dashfoo="float-titlebar"]')!;

  fireEvent.pointerDown(titleBar, { buttons: 1, clientX: 0, clientY: 0, pointerId: 1 });
  fireEvent.pointerMove(panel, { buttons: 1, clientX: 40, clientY: 30, pointerId: 1 });
  fireEvent.pointerUp(panel, { clientX: 40, clientY: 30, pointerId: 1 });

  expect(panel.style.translate).toBe("");
  expect(panel.style.getPropertyValue("--dashfoo-float-left")).toBe("40px");
});

test("a north-west resize keeps the opposite corner where it was", () => {
  render(<DashfooLayout components={components} defaultModel={model()} floatable />);

  const panel = grab(new DOMRect(100, 100, 300, 200));
  const nw = panel.querySelector<HTMLElement>('[data-dashfoo="float-resize"][data-edge="nw"]')!;

  fireEvent.pointerDown(nw, { buttons: 1, clientX: 100, clientY: 100, pointerId: 1 });
  fireEvent.pointerMove(panel, { buttons: 1, clientX: 60, clientY: 70, pointerId: 1 });

  expect(panel.style.translate).toBe("-40px -30px");
  expect(panel.style.width).toBe("340px");
  expect(panel.style.height).toBe("230px");

  fireEvent.pointerMove(panel, { buttons: 1, clientX: -200, clientY: -200, pointerId: 1 });

  expect(panel.style.translate).toBe("-100px -100px");
  expect(panel.style.width).toBe("400px");
  expect(panel.style.height).toBe("300px");
});
