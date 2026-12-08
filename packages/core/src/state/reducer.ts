import { assertNever } from "../lib/assert-never";
import { canCollapseTabset } from "../model/collapse";
import { normalize } from "../model/invariants";
import type { Dashfoo, RowNode, TabsetNode } from "../model/schema";
import type { AttributedNode } from "../model/tree";
import {
  collectTabsetsInRow,
  findAttributedNode,
  findFloat,
  findRow,
  findTab,
  findTabset,
  findTabsetParent,
} from "../model/tree";

import type { Action } from "./actions";
import { removeNode, removeTab, removeTabset } from "./detach";
import { dock } from "./docking";
import { uniqueFloatName } from "./floats";
import { jsonEqual } from "./json-equal";
import type { MutableNodeAttrs } from "./node-attrs";
import {
  mutableRowAttrsSchema,
  mutableTabAttrsSchema,
  mutableTabsetAttrsSchema,
} from "./node-attrs";

const parseNodeAttrs = (node: AttributedNode, attrs: MutableNodeAttrs): MutableNodeAttrs => {
  switch (node.type) {
    case "row": {
      return mutableRowAttrsSchema.parse(attrs);
    }

    case "tab": {
      return mutableTabAttrsSchema.parse(attrs);
    }

    case "tabset": {
      return mutableTabsetAttrsSchema.parse(attrs);
    }

    default: {
      return assertNever(node);
    }
  }
};

type AdjustSplit = Extract<Action, { type: "adjustSplit" }>;

/**
 * Weights and sizes first, so a child that collapses keeps what it expands
 * back to. Then every expand before any collapse: a collapse is only allowed
 * while a sibling stays expanded, and that sibling may be one this action opens.
 */
const adjustSplit = (row: RowNode, action: AdjustSplit): void => {
  for (const [index, child] of row.children.entries()) {
    const change = action.children.at(index);

    child.weight = change?.weight ?? child.weight;

    if (change?.size) {
      child.size = change.size;
    }
  }

  const named = (collapsed: boolean): Array<TabsetNode> =>
    row.children.flatMap((child, index) =>
      child.type === "tabset" && action.children.at(index)?.collapsed === collapsed ? [child] : [],
    );

  for (const tabset of named(false)) {
    tabset.collapsed = undefined;
  }

  for (const tabset of named(true)) {
    if (canCollapseTabset(row, tabset)) {
      tabset.collapsed = true;
    }
  }
};

const applyAction = (draft: Dashfoo, action: Action): void => {
  switch (action.type) {
    case "addNode":
    case "dockFloat":
    case "floatTab":
    case "floatTabset":
    case "moveNode":
    case "moveTabset":
    case "transferIn": {
      dock(draft, action);

      return;
    }

    case "adjustSplit": {
      const row = findRow(draft, action.rowId);

      if (row) {
        adjustSplit(row, action);
      }

      return;
    }

    case "deleteTab": {
      removeTab(draft, action.tabId);

      return;
    }

    case "deleteTabset": {
      removeTabset(draft, action.tabsetId);

      return;
    }

    case "moveFloat": {
      const float = findFloat(draft, action.floatId);

      if (float) {
        float.geometry = action.geometry;
      }

      return;
    }

    case "renameFloat": {
      const float = findFloat(draft, action.floatId);

      if (float) {
        const others = draft.floats.filter((other) => other.id !== action.floatId);
        float.name = uniqueFloatName(action.name, others);
      }

      return;
    }

    case "renameTab": {
      const location = findTab(draft, action.tabId);

      if (location) {
        location.tab.name = action.name;
      }

      return;
    }

    case "selectTab": {
      const tabset = findTabset(draft, action.tabsetId);

      if (tabset) {
        tabset.selected = action.index;
        tabset.collapsed = undefined;
      }

      return;
    }

    case "setActiveTabset": {
      if (findTabset(draft, action.tabsetId)) {
        draft.activeTabsetId = action.tabsetId;
      }

      return;
    }

    case "setFloatMinimized": {
      const float = findFloat(draft, action.floatId);

      if (float) {
        float.minimized = action.minimized;
      }

      return;
    }

    case "setMaximizedTabset": {
      if (action.tabsetId === null) {
        draft.maximizedTabsetId = undefined;
      } else if (
        collectTabsetsInRow(draft.layout).some((tabset) => tabset.id === action.tabsetId)
      ) {
        draft.maximizedTabsetId = action.tabsetId;
      }

      return;
    }

    case "setTabsetCollapsed": {
      const slot = findTabsetParent(draft, action.tabsetId);

      if (!action.collapsed) {
        if (slot) {
          slot.tabset.collapsed = undefined;
        }
      } else if (slot && canCollapseTabset(slot.parent, slot.tabset)) {
        slot.tabset.collapsed = true;
      }

      return;
    }

    case "tearOff":
    case "transferOut": {
      removeNode(draft, action.nodeId);

      return;
    }

    case "updateGlobalAttributes": {
      Object.assign(draft.global, action.attrs);

      return;
    }

    case "updateNodeAttributes": {
      const node = findAttributedNode(draft, action.nodeId);

      if (node) {
        Object.assign(node, parseNodeAttrs(node, action.attrs));
      }

      return;
    }

    default: {
      assertNever(action);
    }
  }
};

/**
 * Returns `model` itself when the action changed nothing, so `history.dispatch`
 * can tell a no-op from an edit by identity. The comparison runs after
 * `normalize`, because only `normalize` knows which edits it will undo.
 */
const reducer = (model: Dashfoo, action: Action): Dashfoo => {
  const draft = structuredClone(model);
  applyAction(draft, action);
  const next = normalize(draft);

  return jsonEqual(next, model) ? model : next;
};

export { reducer };
