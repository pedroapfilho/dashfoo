import type { Action, Dashfoo, TabNode } from "@dashfoo/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";

import type { DashfooHandle } from "../layout/dashfoo-layout";
import { DashfooLayout } from "../layout/dashfoo-layout";

const model = (): Dashfoo => ({
  activeTabsetId: "ts1",
  floats: [],
  global: {},
  layout: {
    children: [
      {
        children: [
          { component: "panel", id: "t1", name: "Chart", type: "tab" },
          { component: "panel", id: "t2", name: "Book", type: "tab" },
        ],
        id: "ts1",
        selected: 0,
        type: "tabset",
        weight: 1,
      },
      {
        children: [{ component: "panel", id: "t3", name: "Trades", type: "tab" }],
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

const countingPanel = () => {
  const rendered = vi.fn<(tabId: string) => void>();

  const Panel = ({ node }: { node: TabNode }): ReactNode => {
    rendered(node.id);

    return <div>{node.name}</div>;
  };

  return { components: { panel: Panel }, rendered };
};

describe("render containment", () => {
  test("selecting a tab renders no panel again, in its tabset or another", () => {
    const { components, rendered } = countingPanel();
    render(<DashfooLayout components={components} defaultModel={model()} keepMounted />);
    rendered.mockClear();

    fireEvent.click(screen.getByRole("tab", { name: "Book" }));

    expect(screen.getByRole("tab", { name: "Book" })).toHaveAttribute("aria-selected", "true");
    expect(rendered).not.toHaveBeenCalled();
  });

  test("renaming a tab renders only that tab's panel", () => {
    const { components, rendered } = countingPanel();
    const handle = createRef<DashfooHandle>();

    render(
      <DashfooLayout components={components} defaultModel={model()} keepMounted ref={handle} />,
    );
    rendered.mockClear();

    act(() => {
      handle.current?.renameTab("t3", "Orders");
    });

    expect(screen.getByText("Orders", { selector: "div" })).toBeInTheDocument();
    expect(rendered.mock.calls).toEqual([["t3"]]);
  });

  test("an action hands the tabsets it did not touch back unchanged", () => {
    const handle = createRef<DashfooHandle>();
    const { components } = countingPanel();
    render(<DashfooLayout components={components} defaultModel={model()} ref={handle} />);

    const before = handle.current?.getModel();

    act(() => {
      handle.current?.selectTab("ts1", 1);
    });

    const after = handle.current?.getModel();

    expect(after).not.toBe(before);
    expect(after?.layout.children[1]).toBe(before?.layout.children[1]);
  });

  test("a vetoed close does not take the focus when the tab is removed later", () => {
    const veto = { on: true };
    const handle = createRef<DashfooHandle>();
    const { components } = countingPanel();

    const handleAction = (action: Action): Action | null =>
      veto.on && action.type === "deleteTab" ? null : action;

    render(
      <DashfooLayout
        components={components}
        defaultModel={model()}
        onAction={handleAction}
        ref={handle}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Close Book" }));

    const trades = screen.getByRole("tab", { name: "Trades" });
    trades.focus();
    veto.on = false;

    act(() => {
      handle.current?.closeTab("t2");
    });

    expect(screen.queryByRole("tab", { name: "Book" })).not.toBeInTheDocument();
    expect(trades).toHaveFocus();
  });

  test("closing a tab still moves the focus to the tab selected after it", () => {
    const { components } = countingPanel();
    render(<DashfooLayout components={components} defaultModel={model()} />);

    fireEvent.click(screen.getByRole("button", { name: "Close Chart" }));

    expect(screen.getByRole("tab", { name: "Book" })).toHaveFocus();
  });
});
