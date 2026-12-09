import type { Dashfoo } from "@dashfoo/core";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { useDashfooStore } from "./store";

const model = (): Dashfoo => ({
  activeTabsetId: "ts1",
  floats: [],
  global: {},
  layout: {
    children: [
      {
        children: [{ component: "c", id: "t1", name: "T1", type: "tab" }],
        id: "ts1",
        selected: 0,
        type: "tabset",
        weight: 60,
      },
      {
        children: [{ component: "c", id: "t2", name: "T2", type: "tab" }],
        id: "ts2",
        selected: 0,
        type: "tabset",
        weight: 40,
      },
    ],
    id: "root",
    orientation: "row",
    type: "row",
    weight: 1,
  },
  version: 1,
});

describe("useDashfooStore (uncontrolled)", () => {
  test("exposes the default model", () => {
    const { result } = renderHook(() => useDashfooStore({ defaultModel: model() }));

    expect(result.current.model.activeTabsetId).toBe("ts1");
  });

  test("dispatch updates the model and fires onModelChange", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();
    const { result } = renderHook(() => useDashfooStore({ defaultModel: model(), onModelChange }));

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });

    expect(result.current.model.activeTabsetId).toBe("ts2");
    expect(onModelChange).toHaveBeenCalledWith(
      expect.objectContaining({ activeTabsetId: "ts2" }),
      expect.objectContaining({ type: "setActiveTabset" }),
    );
  });

  test("undo and redo walk the history", () => {
    const { result } = renderHook(() => useDashfooStore({ defaultModel: model() }));

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });
    expect(result.current.canUndo()).toBe(true);

    act(() => {
      result.current.undo();
    });
    expect(result.current.model.activeTabsetId).toBe("ts1");

    act(() => {
      result.current.redo();
    });
    expect(result.current.model.activeTabsetId).toBe("ts2");
  });

  test("undo and redo fire onActiveTabsetChange with the restored id", () => {
    const onActiveTabsetChange = vi.fn<(tabsetId: string | undefined) => void>();
    const onModelChange = vi.fn<(model: Dashfoo) => void>();

    const { result } = renderHook(() =>
      useDashfooStore({ defaultModel: model(), onActiveTabsetChange, onModelChange }),
    );

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });
    expect(onActiveTabsetChange).toHaveBeenLastCalledWith("ts2");

    act(() => {
      result.current.undo();
    });
    expect(result.current.model.activeTabsetId).toBe("ts1");
    expect(onModelChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ activeTabsetId: "ts1" }),
      undefined,
    );
    expect(onActiveTabsetChange).toHaveBeenLastCalledWith("ts1");

    act(() => {
      result.current.redo();
    });
    expect(result.current.model.activeTabsetId).toBe("ts2");
    expect(onActiveTabsetChange).toHaveBeenLastCalledWith("ts2");
  });

  test("undo and redo fire onMaximizedTabsetChange with the restored id", () => {
    const onMaximizedTabsetChange = vi.fn<(tabsetId: string | undefined) => void>();

    const { result } = renderHook(() =>
      useDashfooStore({ defaultModel: model(), onMaximizedTabsetChange }),
    );

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setMaximizedTabset" });
    });
    expect(onMaximizedTabsetChange).toHaveBeenLastCalledWith("ts2");

    act(() => {
      result.current.undo();
    });
    expect(result.current.model.maximizedTabsetId).toBeUndefined();
    expect(onMaximizedTabsetChange).toHaveBeenLastCalledWith(undefined);

    act(() => {
      result.current.redo();
    });
    expect(onMaximizedTabsetChange).toHaveBeenLastCalledWith("ts2");
  });

  test("undo at the bottom of an empty stack does not fire onModelChange", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();
    const { result } = renderHook(() => useDashfooStore({ defaultModel: model(), onModelChange }));

    expect(result.current.canUndo()).toBe(false);
    act(() => {
      result.current.undo();
    });

    expect(onModelChange).not.toHaveBeenCalled();
  });

  test("setModel replaces the document and clears history", () => {
    const { result } = renderHook(() => useDashfooStore({ defaultModel: model() }));

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });
    expect(result.current.canUndo()).toBe(true);

    const replacement = model();
    replacement.activeTabsetId = "ts2";
    act(() => {
      result.current.setModel(replacement);
    });

    expect(result.current.model.activeTabsetId).toBe("ts2");
    expect(result.current.canUndo()).toBe(false);
  });

  test("reset restores the default model silently and clears history", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();
    const { result } = renderHook(() => useDashfooStore({ defaultModel: model(), onModelChange }));

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });
    onModelChange.mockClear();
    act(() => {
      result.current.reset();
    });

    expect(result.current.model.activeTabsetId).toBe("ts1");
    expect(result.current.canUndo()).toBe(false);
    expect(onModelChange).not.toHaveBeenCalled();
  });
});

describe("useDashfooStore (controlled)", () => {
  test("renders the model prop and routes changes through onModelChange", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();

    const { rerender, result } = renderHook(
      ({ current }) => useDashfooStore({ model: current, onModelChange }),
      { initialProps: { current: model() } },
    );

    expect(result.current.model.activeTabsetId).toBe("ts1");

    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });

    expect(result.current.model.activeTabsetId).toBe("ts1");
    expect(onModelChange).toHaveBeenCalledWith(
      expect.objectContaining({ activeTabsetId: "ts2" }),
      expect.objectContaining({ type: "setActiveTabset" }),
    );

    const next = model();
    next.activeTabsetId = "ts2";
    rerender({ current: next });

    expect(result.current.model.activeTabsetId).toBe("ts2");
  });

  test("undo and redo are no-ops that never fire onModelChange", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();
    const initialModel = model();

    const { result } = renderHook(
      ({ current }) => useDashfooStore({ model: current, onModelChange }),
      { initialProps: { current: initialModel } },
    );

    act(() => {
      result.current.undo();
    });
    act(() => {
      result.current.redo();
    });

    expect(onModelChange).not.toHaveBeenCalled();
    expect(result.current.model.activeTabsetId).toBe("ts1");
  });

  test("setModel and reset warn and leave the controlled model alone", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result } = renderHook(() => useDashfooStore({ model: model() }));

    act(() => {
      result.current.setModel({ ...model(), activeTabsetId: "ts2" });
      result.current.reset();
    });

    expect(result.current.model.activeTabsetId).toBe("ts1");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("while `model` is controlled"));
    warn.mockRestore();
  });

  test("a change the host does not apply does not accumulate into the next one", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();

    const { result } = renderHook(
      ({ current }) => useDashfooStore({ model: current, onModelChange }),
      { initialProps: { current: model() } },
    );

    act(() => {
      result.current.dispatch({ name: "ignored", tabId: "t1", type: "renameTab" });
    });
    act(() => {
      result.current.dispatch({ tabsetId: "ts2", type: "setActiveTabset" });
    });

    const second = onModelChange.mock.calls[1]?.[0];
    expect(second?.activeTabsetId).toBe("ts2");
    expect(second?.layout.children[0]).toMatchObject({
      children: [expect.objectContaining({ name: "T1" })],
    });
  });

  test("a dispatch held from an earlier render reduces from the model on screen", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();

    const { rerender, result } = renderHook(
      ({ current }) => useDashfooStore({ model: current, onModelChange }),
      { initialProps: { current: model() } },
    );

    const { dispatch } = result.current;

    rerender({ current: { ...model(), activeTabsetId: "ts2" } });

    act(() => {
      dispatch({ name: "Renamed", tabId: "t1", type: "renameTab" });
    });

    expect(onModelChange.mock.calls[0]?.[0].activeTabsetId).toBe("ts2");
  });

  test("an action that changes nothing does not fire onModelChange", () => {
    const onModelChange = vi.fn<(model: Dashfoo) => void>();

    const { result } = renderHook(
      ({ current }) => useDashfooStore({ model: current, onModelChange }),
      { initialProps: { current: model() } },
    );

    act(() => {
      result.current.dispatch({ tabsetId: "ts1", type: "setActiveTabset" });
    });

    expect(onModelChange).not.toHaveBeenCalled();
  });
});
