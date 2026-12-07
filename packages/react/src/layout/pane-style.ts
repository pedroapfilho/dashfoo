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

/** Keeps a vanishing weight from turning every grow factor into `Infinity`. */
const MAX_GROW_SCALE = 1e6;

type Yield = {
  /** What the expanded panes do not get: the gutters and every collapsed pane's declared size. */
  reserved: string;
  /** The pixel minimums of all expanded panes, or `undefined` when one of them is in a relative unit. */
  total: number | undefined;
};

// shortcut: no minimum in a row yields when one of them is in a relative unit, and a pane collapsed to its strip is not subtracted; upgrade when a layout needs it
const minimumCss = (
  child: LayoutChild,
  minimum: number | undefined,
  { reserved, total }: Yield,
): string | undefined => {
  if (child.min && child.min.unit !== "px") {
    return toCssLength(child.min);
  }

  if (minimum === undefined) {
    return undefined;
  }

  return total === undefined || total <= 0
    ? `${minimum}px`
    : `min(${minimum}px, calc((100% - ${reserved}) * ${minimum / total}))`;
};

const sum = (values: Iterable<number | undefined>): number | undefined => {
  let total: number | undefined = 0;

  for (const value of values) {
    total = total === undefined || value === undefined ? undefined : total + value;
  }

  return total;
};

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

  const collapsedSizes = node.children.flatMap((child) =>
    collapsedIds.has(child.id) && child.type === "tabset" && child.collapsedSize
      ? [toCssLength(child.collapsedSize)]
      : [],
  );

  const yielding: Yield = {
    reserved: [`${gutter * (node.children.length - 1)}px`, ...collapsedSizes].join(" - "),
    total: sum(minimums.values()),
  };

  const smallest = Math.min(
    ...expanded.flatMap((child) => (child.size || child.weight <= 0 ? [] : [child.weight])),
  );

  // Grow factors below one leave part of the row empty, at once when they sum below one and otherwise once a sibling hits a limit.
  const scale = smallest < 1 ? Math.min(1 / smallest, MAX_GROW_SCALE) : 1;
  const lastFlexible = expanded.findLast((child) => child.size === undefined) ?? expanded.at(-1);

  return node.children.map((child) =>
    collapsedIds.has(child.id)
      ? collapsedSizing(child)
      : {
          basis: child.size ? toCssLength(child.size) : "0px",
          // A split of only sized children still has to fill its row, so the last one takes the slack.
          grow: child.size === undefined ? child.weight * scale : Number(child === lastFlexible),
          max: child.max ? toCssLength(child.max) : undefined,
          min: minimumCss(child, minimums.get(child.id), yielding),
        },
  );
};

export { descendantMinSize, paneSizing };

export type { PaneSizing };
