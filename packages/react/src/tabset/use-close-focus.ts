"use client";

import type { TabsetNode } from "@dashfoo/core";
import type { RefObject } from "react";
import { useEffect, useRef } from "react";
import { useStore } from "zustand";

import { findTabButton } from "../lib/dom-ids";

import type { TabsetStore } from "./tabset-store";

/**
 * After `closeTab` removes a tab, the focus goes to the tab selected in its
 * place. Decided once, in the render the close asked for: a tab still here then
 * was vetoed, and must not take the focus when something else removes it later.
 */
const useCloseFocus = (
  store: TabsetStore,
  node: TabsetNode,
  tabsetRef: RefObject<HTMLElement | null>,
): void => {
  const closeRequest = useStore(store, (state) => state.closeRequest);
  const handled = useRef(closeRequest);

  useEffect(() => {
    if (closeRequest === null || closeRequest === handled.current) {
      return;
    }

    handled.current = closeRequest;

    if (node.children.some((tab) => tab.id === closeRequest.tabId)) {
      return;
    }

    const selectedTab = node.children[node.selected];
    const { documentId } = store.getState();

    if (selectedTab) {
      findTabButton(tabsetRef.current, documentId, node.id, selectedTab.id)?.focus();
    } else {
      tabsetRef.current?.focus();
    }
  }, [closeRequest, node.children, node.selected, node.id, store, tabsetRef]);
};

export { useCloseFocus };
