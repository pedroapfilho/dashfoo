import type { RowNode } from "@dashfoo/core";
import { toCssLength } from "@dashfoo/core";

type LayoutChild = RowNode["children"][number];

/** In pixels, or `undefined` when a minimum is set in a relative unit. `gutter` is what each boundary inside a nested row adds along that row's axis. */
const descendantMinSize = (
  child: LayoutChild,
  axis: RowNode["orientation"],
  tabsetMinSize: number,
  gutter: number,
): number | undefined => {
  if (child.min !== undefined) {
    return child.min.unit === "px" ? child.min.value : undefined;
  }

  if (child.type === "tabset") {
    return tabsetMinSize;
  }

  const childMinimums: Array<number> = [];

  for (const grandchild of child.children) {
    const minimum = descendantMinSize(grandchild, axis, tabsetMinSize, gutter);

    if (minimum === undefined) {
      return undefined;
    }

    childMinimums.push(minimum);
  }

  if (childMinimums.length === 0) {
    return undefined;
  }

  return child.orientation === axis
    ? childMinimums.reduce((sum, value) => sum + value, 0) + gutter * (childMinimums.length - 1)
    : Math.max(...childMinimums);
};

/** One pane's share of its split, as the values its CSS custom properties take. */
type PaneSizing = {
  basis: string;
  grow: number;
  max: string | undefined;
  min: string | undefined;
};

type PaneStyleOptions = {
  collapsedIds: ReadonlySet<string>;
  gutter: number;
  node: RowNode;
  tabsetMinSize: number;
};

const collapsedSizing = (child: LayoutChild): PaneSizing => ({
  basis: child.type === "tabset" && child.collapsedSize ? toCssLength(child.collapsedSize) : "auto",
  grow: 0,
  max: undefined,
  min: undefined,
});

/**
 * The whole split as CSS, straight from the model, so the server renders the
 * sizes the client keeps. A minimum the split is too small for yields in
 * proportion instead of overflowing.
 */
const paneSizing = ({
  collapsedIds,
  gutter,
  node,
  tabsetMinSize,
}: PaneStyleOptions): Array<PaneSizing> => {
  const expanded = node.children.filter((child) => !collapsedIds.has(child.id));

  const minimums = new Map(
    expanded.map((child) => [
      child.id,
      descendantMinSize(child, node.orientation, tabsetMinSize, gutter),
    ]),
  );

  let minimumTotal: number | undefined = 0;

  for (const minimum of minimums.values()) {
    minimumTotal =
      minimumTotal === undefined || minimum === undefined ? undefined : minimumTotal + minimum;
  }

  const gutters = gutter * (node.children.length - 1);
  const lastFlexible = expanded.findLast((child) => child.size === undefined) ?? expanded.at(-1);

  return node.children.map((child) => {
    if (collapsedIds.has(child.id)) {
      return collapsedSizing(child);
    }

    const minimum = minimums.get(child.id);
    const explicit = child.min ? toCssLength(child.min) : undefined;

    // shortcut: a minimum in a relative unit, or beside a collapsed pane, does not yield; upgrade when a layout needs it
    const yielding =
      minimum !== undefined && minimumTotal !== undefined && minimumTotal > 0
        ? `min(${minimum}px, calc((100% - ${gutters}px) * ${minimum / minimumTotal}))`
        : undefined;

    return {
      basis: child.size ? toCssLength(child.size) : "0px",
      // A split of only sized children still has to fill its row, so the last one takes the slack.
      grow: child.size === undefined ? child.weight : Number(child === lastFlexible),
      max: child.max ? toCssLength(child.max) : undefined,
      min: yielding ?? explicit,
    };
  });
};

export { descendantMinSize, paneSizing };

export type { PaneSizing };
