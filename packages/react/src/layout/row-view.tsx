"use client";

import type { RowNode, SnapConfig, TabsetNode } from "@dashfoo/core";
import { collectTabsetsInRow } from "@dashfoo/core";
import { resolveSnapGrid } from "@dashfoo/core/internal";
import type { ReactNode } from "react";
import { Fragment, memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { useTabsetDroppable } from "../drag/drag-hooks";
import { resizePanelId } from "../lib/dom-ids";
import { mergeRefs } from "../lib/merge-refs";
import { PART } from "../lib/parts";
import { TabsetView } from "../tabset/tabset-view";

import { useLayout } from "./layout-store";
import type { PaneSizing } from "./pane-style";
import { descendantMinSize, paneSizing } from "./pane-style";
import { RowSplitter } from "./row-splitter";
import type { SplitterValues } from "./split-measure";
import { isCollapsibleChild, measureSplit, splitterValues } from "./split-measure";
import type { SplitMove } from "./split-move";
import { moveSplit } from "./split-move";
import type { SplitSession } from "./split-session";
import { beginSplitSession, RESIZING } from "./split-session";
import type { TabsetSlot } from "./tabset-slot";
import { TabsetSlotContext } from "./tabset-slot";
import { useCollapseToFit } from "./use-collapse-to-fit";
import { GutterContext, useGutter, useGutterRoot } from "./use-gutter";

type LayoutChild = RowNode["children"][number];

type RowViewProps = {
  node: RowNode;

  renderTabset?: (node: TabsetNode) => ReactNode;
};

type RowGroupProps = RowViewProps & { isRoot?: boolean };

const tabsetView = (node: TabsetNode, renderTabset: RowViewProps["renderTabset"]): ReactNode =>
  renderTabset?.(node) ?? <TabsetView node={node} />;

type RowPaneContentProps = Pick<RowViewProps, "renderTabset"> & {
  child: LayoutChild;
  slot: TabsetSlot;
};

/**
 * A nested row, or a tabset told what its split allows it. Memoized on the
 * node, which an action that left it alone hands back unchanged, so an edit
 * renders only the panes on its way.
 */
const RowPaneContent = memo(({ child, renderTabset, slot }: RowPaneContentProps): ReactNode =>
  child.type === "row" ? (
    // oxlint-disable-next-line no-use-before-define -- RowGroup and its panes recurse into each other
    <RowGroup node={child} renderTabset={renderTabset} />
  ) : (
    <TabsetSlotContext.Provider value={slot}>
      {tabsetView(child, renderTabset)}
    </TabsetSlotContext.Provider>
  ),
);

RowPaneContent.displayName = "RowPaneContent";

type RowPaneProps = RowPaneContentProps & { domId: string; sizing: PaneSizing | undefined };

const RowPane = ({
  child,
  domId,
  renderTabset,
  sizing,
  slot: { alone, canCollapse, collapsed, collapsedToFit, orientation },
}: RowPaneProps): ReactNode => {
  const slot = useMemo(
    () => ({ alone, canCollapse, collapsed, collapsedToFit, orientation }),
    [alone, canCollapse, collapsed, collapsedToFit, orientation],
  );

  return (
    <div
      data-collapsed={collapsed ? "" : undefined}
      data-dashfoo={PART.pane}
      data-node-id={child.id}
      id={domId}
      style={{
        "--dashfoo-pane-basis": sizing?.basis,
        "--dashfoo-pane-grow": sizing?.grow,
        "--dashfoo-pane-max": sizing?.max,
        "--dashfoo-pane-min": sizing?.min,
      }}
    >
      <RowPaneContent child={child} renderTabset={renderTabset} slot={slot} />
    </div>
  );
};

const isModelCollapsed = (child: LayoutChild): boolean =>
  child.type === "tabset" && child.collapsed === true;

const isLocked = (child: LayoutChild): boolean => child.enableResize === false;

/** A splitter with only locked panes on one side has nothing it can move. */
const boundaryLocked = (node: RowNode, index: number): boolean =>
  node.children.slice(0, index).every(isLocked) || node.children.slice(index).every(isLocked);

/** The share of the split's weight a pane holds, out of 100; a collapsed one holds none. */
const shareOf = (
  child: LayoutChild | undefined,
  collapsedIds: ReadonlySet<string>,
  weightTotal: number,
): number =>
  child && weightTotal > 0 && !collapsedIds.has(child.id) ? (child.weight / weightTotal) * 100 : 0;

/** What a splitter is labelled with: the tabset's own name, or its selected tab's. */
const paneName = (child: LayoutChild | undefined): string | undefined =>
  child?.type === "tabset" ? (child.name ?? child.children[child.selected]?.name) : undefined;

type RowSplit = {
  begin: (boundary: number, splitter: HTMLElement) => SplitSession | null;
  collapsedIds: ReadonlySet<string>;
  describe: (boundary: number) => SplitterValues | null;
  elementRef: (element: HTMLDivElement | null) => void;
  fitIds: ReadonlySet<string>;
  move: (boundary: number, change: SplitMove) => boolean;
  resizable: boolean;
  sizing: Array<PaneSizing>;
};

const SIZING_KEYS = ["enableResize", "max", "min", "size", "weight"] as const;

/**
 * A gesture measures the panes it starts with. When the split's children or
 * their sizing change under it, or the split goes away, the gesture is dropped,
 * so it cannot leave its live sizes behind or commit one layout onto another.
 */
const useGestureGuard = (node: RowNode): ((session: SplitSession) => SplitSession) => {
  const active = useRef<SplitSession | null>(null);

  const structure = JSON.stringify([
    node.orientation,
    node.children.map((child) => [
      child.id,
      child.type === "tabset" && child.collapsed,
      ...SIZING_KEYS.map((key) => child[key]),
    ]),
  ]);

  useLayoutEffect(
    () => () => {
      active.current?.abandon();
      active.current = null;
    },
    [structure],
  );

  return (session) => {
    active.current = session;

    return session;
  };
};

/** Everything a row's panes and splitters read: who is collapsed, the CSS each pane takes, and how a resize starts. */
const useRowSplit = (node: RowNode): RowSplit => {
  const dispatch = useLayout((state) => state.dispatch);
  const globalSnap = useLayout((state) => state.snap);
  const onResize = useLayout((state) => state.onResize);
  const preview = useLayout((state) => state.resizePreview);
  const resizable = useLayout((state) => state.resizableSplits);
  const tabsetMinSize = useLayout((state) => state.tabsetMinSize);
  const horizontal = node.orientation === "row";
  const { groupRef: gutterRef, gutter } = useGutter(horizontal, node.children.length);
  const [group, setGroup] = useState<HTMLDivElement | null>(null);
  const [live, setLive] = useState<ReadonlyMap<string, boolean> | null>(null);
  const effectiveSnap: SnapConfig | null = node.snap ?? globalSnap;

  const snap = useMemo(
    () => resolveSnapGrid(effectiveSnap, node.children.length),
    [effectiveSnap, node.children.length],
  );

  const fitIds = useCollapseToFit({
    group,
    minPixels: (child) => descendantMinSize(child, node.orientation, tabsetMinSize, gutter),
    node,
  });

  const collapsedIds = useMemo(
    () =>
      new Set(
        node.children.flatMap((child) =>
          (live?.get(child.id) ?? (fitIds.has(child.id) || isModelCollapsed(child)))
            ? [child.id]
            : [],
        ),
      ),
    [fitIds, live, node.children],
  );

  const elementRef = useMemo(() => mergeRefs<HTMLDivElement>(gutterRef, setGroup), [gutterRef]);

  // A collapse crossed or undone mid-drag is rendered at once, so the pane shows what its new size is for in the same frame.
  const showLive = (value: ReadonlyMap<string, boolean> | null, ended: boolean): void => {
    if (ended) {
      setLive(value);
    } else {
      // oxlint-disable-next-line node/no-sync -- React's flushSync, not a blocking Node call, and only in the frame a drag crosses a collapse
      flushSync(() => {
        setLive(value);
      });
    }
  };

  const guard = useGestureGuard(node);
  const options = { collapsedIds, dispatch, fitIds, gutter, node, snap, tabsetMinSize };

  // One gesture at a time on a split: its panes hold live sizes that the gesture, not the model, is still moving.
  const idle = (): HTMLElement | null => (group?.hasAttribute(RESIZING) === false ? group : null);

  const begin = (boundary: number, splitter: HTMLElement): SplitSession | null => {
    const element = resizable ? idle() : null;

    return element
      ? guard(
          beginSplitSession(element, splitter, boundary, {
            ...options,
            onLiveCollapse: showLive,
            onResize,
            preview,
          }),
        )
      : null;
  };

  const describe = (boundary: number): SplitterValues | null => {
    const element = idle();

    return element ? splitterValues(measureSplit(element, options), boundary) : null;
  };

  const move = (boundary: number, change: SplitMove): boolean => {
    const element = resizable ? idle() : null;

    if (element) {
      moveSplit(element, boundary, change, options);
    }

    return element !== null;
  };

  return {
    begin,
    collapsedIds,
    describe,
    elementRef,
    fitIds,
    move,
    resizable,
    sizing: paneSizing({ collapsedIds, gutter, node, tabsetMinSize }),
  };
};

const RowGroup = ({ isRoot = false, node, renderTabset }: RowGroupProps): ReactNode => {
  const dispatch = useLayout((state) => state.dispatch);
  const documentId = useLayout((state) => state.documentId);
  const split = useRowSplit(node);
  const { begin, collapsedIds, describe, elementRef, fitIds, move, resizable, sizing } = split;
  const alone = isRoot && node.children.length === 1;

  const weightTotal = node.children.reduce(
    (sum, child) => sum + (collapsedIds.has(child.id) ? 0 : child.weight),
    0,
  );

  /** Enter acts on the pane the splitter controls, the one before it, as the window-splitter pattern has it. */
  const toggleCollapse = (boundary: number): void => {
    const target = node.children[boundary];

    if (target && !isLocked(target) && isCollapsibleChild(node, target) && !fitIds.has(target.id)) {
      dispatch({
        collapsed: target.collapsed !== true,
        tabsetId: target.id,
        type: "setTabsetCollapsed",
      });
    }
  };

  return (
    <div
      data-dashfoo={PART.row}
      data-orientation={node.orientation}
      data-row-id={node.id}
      ref={elementRef}
    >
      {node.children.map((child, index) => (
        <Fragment key={child.id}>
          {index > 0 ? (
            <RowSplitter
              control={{
                begin: (splitter) => begin(index - 1, splitter),
                describe: () => describe(index - 1),
                move: (change) => move(index - 1, change),
              }}
              controls={resizePanelId(documentId, node.children[index - 1]?.id ?? "")}
              disabled={!resizable || boundaryLocked(node, index)}
              label={paneName(node.children[index - 1])}
              onToggleCollapse={() => {
                toggleCollapse(index - 1);
              }}
              orientation={node.orientation}
              value={shareOf(node.children[index - 1], collapsedIds, weightTotal)}
            />
          ) : null}
          <RowPane
            child={child}
            domId={resizePanelId(documentId, child.id)}
            renderTabset={renderTabset}
            sizing={sizing[index]}
            slot={{
              alone,
              canCollapse: isCollapsibleChild(node, child) && !collapsedIds.has(child.id),
              collapsed: collapsedIds.has(child.id),
              collapsedToFit: fitIds.has(child.id),
              orientation: node.orientation,
            }}
          />
        </Fragment>
      ))}
    </div>
  );
};

const RowRoot = ({ node, renderTabset }: RowViewProps): ReactNode => {
  const gutter = useGutterRoot();

  return (
    <GutterContext.Provider value={gutter}>
      <RowGroup isRoot node={node} renderTabset={renderTabset} />
    </GutterContext.Provider>
  );
};

/** A layout whose last tabset left still takes drops: its row id seeds the next tabset. */
const EmptyLayout = ({ rowId }: { rowId: string }): ReactNode => {
  const { ref } = useTabsetDroppable(rowId);

  return <div data-dashfoo="layout-empty" ref={ref} />;
};

/**
 * The rows of a layout, or only its maximized tabset while one is maximized, so
 * every layout honors maximize without branching on it.
 */
const RowView = ({ node, renderTabset }: RowViewProps): ReactNode => {
  const maximizedTabsetId = useLayout((state) => state.maximizedTabsetId);

  const maximized =
    maximizedTabsetId === undefined
      ? undefined
      : collectTabsetsInRow(node).find((tabset) => tabset.id === maximizedTabsetId);

  if (maximized) {
    return tabsetView(maximized, renderTabset);
  }

  if (node.children.length === 0) {
    return <EmptyLayout rowId={node.id} />;
  }

  return <RowRoot node={node} renderTabset={renderTabset} />;
};

export { RowView };

export type { RowViewProps };
