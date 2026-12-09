"use client";

import type { RowNode } from "@dashfoo/core";
import { collapseToFit, toPixels } from "@dashfoo/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { childParts, PART } from "../lib/parts";

import { dimensionContext, headerSizeOf, isCollapsibleChild, spaceForPanes } from "./split-measure";

type LayoutChild = RowNode["children"][number];

type CollapseToFitOptions = {
  group: HTMLElement | null;
  minPixels: (child: LayoutChild) => number | undefined;
  node: RowNode;
};

const EMPTY: ReadonlySet<string> = new Set();

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((id) => b.has(id));

/**
 * The ids of the children shown collapsed though the model has them expanded,
 * because the split is too small for its minimums. Nothing is measured, and
 * nothing observed, in a split with no collapsible child.
 */
const useCollapseToFit = ({
  group,
  minPixels,
  node,
}: CollapseToFitOptions): ReadonlySet<string> => {
  const [fitIds, setFitIds] = useState<ReadonlySet<string>>(EMPTY);
  const collapsible = node.children.some((child) => isCollapsibleChild(node, child));

  const reconcile = (): void => {
    const available = group && collapsible ? spaceForPanes(group, node.orientation) : 0;

    // A split with no box (hidden, or not laid out yet) has nothing to fit into.
    if (!group || available <= 0) {
      setFitIds((current) => (current.size === 0 ? current : EMPTY));

      return;
    }

    const elements = childParts(group, PART.pane);
    const context = dimensionContext(group, node.orientation === "row");

    const next = collapseToFit(
      node.children.map((child, index) => {
        const collapsed = child.type === "tabset" && child.collapsed === true;
        const vertical = node.orientation === "row" && (collapsed || fitIds.has(child.id));

        return {
          collapsed,
          eligible: isCollapsibleChild(node, child) && !collapsed,
          header: headerSizeOf(child, elements[index], context, vertical),
          id: child.id,
          minimum: child.min ? toPixels(child.min, context) : (minPixels(child) ?? 0),
        };
      }),
      available,
    );

    setFitIds((current) => (sameSet(current, next) ? current : next));
  };

  const reconcileRef = useRef(reconcile);

  useLayoutEffect(() => {
    reconcileRef.current = reconcile;
  });

  useLayoutEffect(() => {
    reconcileRef.current();
  }, [group, node.children]);

  // Only the split's own size can make room for a pane collapsed to fit, and a
  // splitter drag leaves that unchanged, so this never fights the user.
  useEffect(() => {
    if (!group || !collapsible) {
      return undefined;
    }

    let frame: number | undefined;

    // A state change inside the observer's own callback would resize the panes it is still reporting on.
    const observer = new ResizeObserver(() => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined;
        reconcileRef.current();
      });
    });

    observer.observe(group);

    return () => {
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }

      observer.disconnect();
    };
  }, [collapsible, group]);

  return fitIds;
};

export { useCollapseToFit };
