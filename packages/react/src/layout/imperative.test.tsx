import type { Action, Dashfoo } from "@dashfoo/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { assert, describe, expect, test, vi } from "vitest";

import type { DashfooHandle } from "./dashfoo-layout";
import { DashfooLayout } from "./dashfoo-layout";

const model = (): Dashfoo => ({
  activeTabsetId: "ts1",
  floats: [],
  global: {},
  layout: {
    children: [
      {
        children: [
          { component: "chart", id: "t1", name: "Chart", type: "tab" },
          { component: "book", id: "t2", name: "Book", type: "tab" },
        ],
        id: "ts1",
        selected: 0,
        type: "tabset",
        weight: 1,
      },
      {
        children: [{ component: "trades", id: "t3", name: "Trades", type: "tab" }],
        id: "ts2",
        selected: 0,
        type: "tabset",
        weight: 1,
      },
    ],
    id: "root",
    orientation: "row",
    type: "row",
    weight: 1,
  },
  version: 1,
});

const components = {
  book: () => <div>BOOK</div>,
  chart: () => <div>CHART</div>,
  trades: () => <div>TRADES</div>,
};

describe("imperative handle", () => {
  test("moves and closes tabs and tabsets without spelling out actions", () => {
    const ref = createRef<DashfooHandle>();
    render(<DashfooLayout components={components} defaultModel={model()} ref={ref} />);

    act(() => ref.current?.moveTab("t2", { targetId: "ts2" }));

    expect(ref.current?.getModel().layout.children.map((child) => child.children.length)).toEqual([
      1, 2,
    ]);

    act(() => ref.current?.moveTabset("ts2", { location: "split-left", targetId: "ts1" }));

    expect(ref.current?.getModel().layout.children.map((child) => child.id)).toEqual([
      "ts2",
      "ts1",
    ]);

    act(() => ref.current?.closeTabset("ts2"));

    expect(ref.current?.getModel().layout.children.map((child) => child.id)).toEqual(["ts1"]);
  });

  test("resize gives a node a definite size from a number or a CSS length", () => {
    const ref = createRef<DashfooHandle>();
    render(<DashfooLayout components={components} defaultModel={model()} ref={ref} />);

    act(() => ref.current?.resize("ts1", "30%"));

    expect(ref.current?.getModel().layout.children.at(0)?.size).toEqual({ unit: "%", value: 30 });

    act(() => ref.current?.resize("ts1", 280));

    expect(ref.current?.getModel().layout.children.at(0)?.size).toEqual({ unit: "px", value: 280 });
  });

  test("Delete closes the focused tab, and leaves one that cannot close", () => {
    const fixed = model();
    const first = fixed.layout.children.at(0);

    if (first?.type === "tabset") {
      first.children[0] = {
        component: "chart",
        enableClose: false,
        id: "t1",
        name: "Chart",
        type: "tab",
      };
    }

    render(
      <DashfooLayout className="flex" components={components} defaultModel={fixed} id="main" />,
    );

    fireEvent.keyDown(screen.getByRole("tab", { name: "Chart" }), { key: "Delete" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Trades" }), { key: "Delete" });

    expect(screen.getByRole("tab", { name: "Chart" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Trades" })).not.toBeInTheDocument();
    expect(document.querySelector("#main")).toHaveClass("flex");
  });

  test("exposes getModel + selectTab + undo/redo", () => {
    const ref = createRef<DashfooHandle>();
    render(<DashfooLayout components={components} defaultModel={model()} ref={ref} />);

    expect(ref.current?.getModel().activeTabsetId).toBe("ts1");
    expect(ref.current?.canUndo()).toBe(false);

    act(() => ref.current?.selectTab("ts1", 1));
    expect(screen.getByText("BOOK")).toBeInTheDocument();
    expect(ref.current?.canUndo()).toBe(true);

    act(() => ref.current?.undo());
    expect(screen.getByText("CHART")).toBeInTheDocument();
    expect(ref.current?.canUndo()).toBe(false);
    expect(ref.current?.canRedo()).toBe(true);

    act(() => ref.current?.redo());
    expect(screen.getByText("BOOK")).toBeInTheDocument();
    expect(ref.current?.canRedo()).toBe(false);
  });

  test("floatTabset floats a whole tabset and setFloatMinimized collapses it", () => {
    const ref = createRef<DashfooHandle>();
    render(<DashfooLayout components={components} defaultModel={model()} ref={ref} />);

    act(() => ref.current?.floatTabset("ts2"));
    const [float] = ref.current?.getModel().floats ?? [];
    assert(float);
    expect(float.layout.children.map(({ id }) => id)).toEqual(["ts2"]);

    act(() => ref.current?.setFloatMinimized(float.id, true));
    expect(ref.current?.getModel().floats[0]?.minimized).toBe(true);
  });

  test("closeTab removes a tab via the handle", () => {
    const ref = createRef<DashfooHandle>();
    render(<DashfooLayout components={components} defaultModel={model()} ref={ref} />);

    act(() => ref.current?.closeTab("t2"));

    expect(screen.queryByRole("tab", { name: "Book" })).not.toBeInTheDocument();
  });
});

const vetoDeletes = (action: Action): Action | null =>
  action.type === "deleteTab" ? null : action;

describe("onAction veto", () => {
  test("returning null cancels the action", () => {
    render(<DashfooLayout components={components} defaultModel={model()} onAction={vetoDeletes} />);

    fireEvent.click(screen.getByRole("button", { name: "Close Book" }));

    expect(screen.getByRole("tab", { name: "Book" })).toBeInTheDocument();
  });

  test("a vetoed close does not steal focus on the next unrelated action", () => {
    render(<DashfooLayout components={components} defaultModel={model()} onAction={vetoDeletes} />);

    fireEvent.click(screen.getByRole("button", { name: "Close Book" }));

    const chart = screen.getByRole("tab", { name: "Chart" });
    chart.focus();
    fireEvent.click(chart);

    expect(chart).toHaveFocus();
  });
});

describe("derived callbacks", () => {
  test("onMaximizedTabsetChange fires when a tabset is maximized and restored", () => {
    const spy = vi.fn<(tabsetId: string | undefined) => void>();
    render(
      <DashfooLayout
        components={components}
        defaultModel={model()}
        onMaximizedTabsetChange={spy}
      />,
    );

    const [maximize] = screen.getAllByRole("button", { name: "Maximize" });
    assert(maximize);
    fireEvent.click(maximize);
    expect(spy).toHaveBeenLastCalledWith("ts1");

    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(spy).toHaveBeenLastCalledWith(undefined);
  });
});
