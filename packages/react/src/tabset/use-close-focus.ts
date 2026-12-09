"use client";

import type { TabsetNode } from "@dashfoo/core";
import type { RefObject } from "react";
import { useEffect } from "react";
import { useStore } from "zustand";

import { findTabButton } from "../lib/dom-ids";

import type { TabsetStore } from "./tabset-store";

/**
 * After `closeTab` removes a tab, the focus goes to the tab selected in its
 * place. Decided in the render the close asked for: a tab still here then was
 * vetoed, and its id left pending would take the focus when it is removed later.
 */
const useCloseFocus = (
  store: TabsetStore,
  node: TabsetNode,
  tabsetRef: RefObject<HTMLElement | null>,
): void => {
  const pendingCloseTabId = useStore(store, (state) => state.pendingCloseTabId);

  useEffect(() => {
    if (pendingCloseTabId === null) {
      return;
    }

    store.setState({ pendingCloseTabId: null });

    if (node.children.some((tab) => tab.id === pendingCloseTabId)) {
      return;
    }

    const selectedTab = node.children[node.selected];
    const { documentId } = store.getState();

    if (selectedTab) {
      findTabButton(tabsetRef.current, documentId, node.id, selectedTab.id)?.focus();
    } else {
      tabsetRef.current?.focus();
    }
  }, [node.children, node.selected, node.id, pendingCloseTabId, store, tabsetRef]);
};

export { useCloseFocus };
