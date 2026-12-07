"use client";

import type { TabNode } from "@dashfoo/core";
import { warnOnce } from "@dashfoo/core/internal";
import type { ComponentProps, KeyboardEvent, MouseEvent, ReactNode } from "react";
import { forwardRef, useContext, useEffect, useMemo, useRef } from "react";

import { useDraggedNodeId, useNodeDraggable } from "../drag/drag-hooks";
import { tabCapabilities } from "../layout/capabilities";
import { useLayout } from "../layout/layout-store";
import { panelDomId, tabDomId } from "../lib/dom-ids";
import { mergeRefs } from "../lib/merge-refs";
import { PART, partsIn } from "../lib/parts";
import type { StatefulButtonProps } from "../lib/state-props";
import { resolveStateProps } from "../lib/state-props";
import { CloseIcon } from "../ui/icons";

import {
  TabContext,
  TabsetStoreContext,
  useTab,
  useTabset,
  useTabsetInternals,
} from "./tabset-store";

type TabsetTabProps = ComponentProps<"span"> & { tab: TabNode };

const TabsetTab = forwardRef<HTMLSpanElement, TabsetTabProps>(
  ({ children, tab, ...props }, userRef): ReactNode => {
    const store = useContext(TabsetStoreContext);
    const node = useTabset((state) => state.node);
    const editing = useTabset((state) => state.editingTabId === tab.id);

    const isDragging = useDraggedNodeId("tab") === tab.id;

    const itemRef = useRef<HTMLSpanElement | null>(null);
    const wasEditing = useRef(false);

    const index = node.children.findIndex((child) => child.id === tab.id);

    const orphanAtRender = index === -1;
    useEffect(() => {
      const settled = store?.getState().node.children.some((child) => child.id === tab.id);

      if (settled === false) {
        warnOnce(
          `orphan-tab-${tab.id}`,
          `<Tabset.Tab> for "${tab.id}" is not a child of its Tabset.Root's node; it renders but can never be selected`,
        );
      }
    }, [orphanAtRender, store, tab.id]);

    useEffect(() => {
      if (wasEditing.current && !editing) {
        (itemRef.current && partsIn(itemRef.current, PART.tab).at(0))?.focus();
      }

      wasEditing.current = editing;
    }, [editing]);

    const can = useTabsetInternals((state) => state.can);

    const contextValue = useMemo(
      () => ({ ...tabCapabilities(can, tab), index, tab }),
      [can, index, tab],
    );

    const refCallback = useMemo(() => mergeRefs<HTMLSpanElement>(itemRef, userRef), [userRef]);

    return (
      <TabContext.Provider value={contextValue}>
        <span
          {...props}
          data-dashfoo={PART.tabItem}
          data-dragging={isDragging || undefined}
          data-tab-id={tab.id}
          ref={refCallback}
        >
          {children}
        </span>
      </TabContext.Provider>
    );
  },
);

TabsetTab.displayName = "TabsetTab";

type TabsetTriggerProps = ComponentProps<"button">;

type TabKeys = {
  closable: boolean;
  closeTab: (tabId: string) => void;
  count: number;
  from: number;
  selectTab: (index: number, options?: { focus?: boolean }) => void;
  tabId: string;
};

/** The index a navigation key moves the selection to, or `undefined` for any other key. */
const keyTarget = (key: string, from: number, count: number, rtl: boolean): number | undefined => {
  const previous = (from - 1 + count) % count;
  const next = (from + 1) % count;

  return new Map([
    ["ArrowLeft", rtl ? next : previous],
    ["ArrowRight", rtl ? previous : next],
    ["End", count - 1],
    ["Home", 0],
  ]).get(key);
};

/** Arrows, Home and End move the selection; Delete closes a tab that can close. */
const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, keys: TabKeys): void => {
  if (event.defaultPrevented || keys.count === 0) {
    return;
  }

  const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
  const target = keyTarget(event.key, keys.from, keys.count, rtl);

  if (target !== undefined) {
    event.preventDefault();
    keys.selectTab(target, { focus: true });
  } else if (event.key === "Delete" && keys.closable) {
    event.preventDefault();
    keys.closeTab(keys.tabId);
  }
};

type TriggerHandlers = Pick<TabsetTriggerProps, "onClick" | "onDoubleClick" | "onKeyDown">;

/** The host's own handlers run first; a key it cancels with `preventDefault` is left alone. */
const useTriggerHandlers = ({
  onClick,
  onDoubleClick,
  onKeyDown,
}: TriggerHandlers): Required<TriggerHandlers> => {
  const { closable, index, renamable, tab } = useTab();
  const closeTab = useTabset((state) => state.closeTab);
  const count = useTabset((state) => state.node.children.length);
  const selectTab = useTabset((state) => state.selectTab);
  const startEditing = useTabset((state) => state.startEditing);
  const visualSelected = useTabset((state) => state.visualSelected);

  return {
    onClick: (event) => {
      onClick?.(event);
      selectTab(index);
    },
    onDoubleClick: (event) => {
      onDoubleClick?.(event);

      if (renamable) {
        startEditing(tab.id);
      }
    },
    onKeyDown: (event) => {
      onKeyDown?.(event);

      handleTabKey(event, {
        closable,
        closeTab,
        count,
        // The visual index, not the model's: focus (`tabindex="0"`) sits at that one.
        from: Math.max(visualSelected, 0),
        selectTab,
        tabId: tab.id,
      });
    },
  };
};

const TabsetTrigger = forwardRef<HTMLButtonElement, TabsetTriggerProps>(
  (
    {
      children,
      onClick,
      onDoubleClick,
      onKeyDown,

      ...props
    },
    userRef,
  ): ReactNode => {
    const { draggable, index, tab } = useTab();
    const node = useTabset((state) => state.node);
    const documentId = useTabset((state) => state.documentId);
    const editing = useTabset((state) => state.editingTabId === tab.id);
    const visualSelected = useTabset((state) => state.visualSelected);
    const renderTabLabel = useLayout((state) => state.renderTabLabel);
    const handlers = useTriggerHandlers({ onClick, onDoubleClick, onKeyDown });

    const { ref } = useNodeDraggable("tab", tab.id, { disabled: !draggable, label: tab.name });

    const refCallback = useMemo(() => mergeRefs<HTMLButtonElement>(ref, userRef), [ref, userRef]);

    if (editing) {
      return null;
    }

    const selected = index === visualSelected;

    return (
      <button
        aria-label={renderTabLabel ? tab.name : undefined}
        title={tab.name}
        {...props}
        aria-controls={panelDomId(documentId, node.id)}
        aria-selected={selected}
        data-dashfoo={PART.tab}
        data-tab-id={tab.id}
        id={tabDomId(documentId, node.id, tab.id)}
        {...handlers}
        ref={refCallback}
        role="tab"
        tabIndex={selected ? 0 : -1}
        type="button"
      >
        {children ?? (renderTabLabel ? renderTabLabel(tab) : tab.name)}
      </button>
    );
  },
);

TabsetTrigger.displayName = "TabsetTrigger";

type TabsetCloseButtonState = { isSelected: boolean; tab: TabNode };

type TabsetCloseButtonProps = StatefulButtonProps<TabsetCloseButtonState>;

const TabsetCloseButton = forwardRef<HTMLButtonElement, TabsetCloseButtonProps>(
  ({ onClick, ...props }, ref): ReactNode => {
    const { closable, index, tab } = useTab();
    const closeTab = useTabset((state) => state.closeTab);
    const editing = useTabset((state) => state.editingTabId === tab.id);
    const visualSelected = useTabset((state) => state.visualSelected);

    if (!closable || editing) {
      return null;
    }

    const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
      onClick?.(event);

      event.stopPropagation();
      closeTab(tab.id);
    };

    const isSelected = index === visualSelected;
    const { buttonProps, children } = resolveStateProps(props, { isSelected, tab });

    return (
      <button
        aria-label={`Close ${tab.name}`}
        title={`Close ${tab.name}`}
        {...buttonProps}
        data-dashfoo="tab-close"
        onClick={handleClick}
        ref={ref}
        tabIndex={isSelected ? 0 : -1}
        type="button"
      >
        {children ?? <CloseIcon />}
      </button>
    );
  },
);

TabsetCloseButton.displayName = "TabsetCloseButton";

export { TabsetCloseButton, TabsetTab, TabsetTrigger };

export type { TabsetCloseButtonProps, TabsetCloseButtonState, TabsetTabProps, TabsetTriggerProps };
