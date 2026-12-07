import type { DimensionContext, RowNode, SplitLayout, SplitPane, TabsetNode } from "@dashfoo/core";
import { resizeSplit, toPixels, yieldMinimums } from "@dashfoo/core";
import { canCollapseTabset } from "@dashfoo/core/internal";

import { layoutScale } from "../float/float-geometry";
import { cssPixels } from "../lib/css-pixels";
import { childParts, ownPart, PART, partsIn } from "../lib/parts";

import { descendantMinSize } from "./pane-style";

type LayoutChild = RowNode["children"][number];

const isCollapsibleChild = (node: RowNode, child: LayoutChild): child is TabsetNode =>
  child.type === "tabset" &&
  child.collapsible === true &&
  (child.collapsed === true || canCollapseTabset(node, child));

/**
 * The strip's thickness plus the tabset's border, which a collapsed pane
 * still shows. `vertical`: collapsed in a side-by-side split the strip runs
 * vertically, so its thickness is its width.
 */
const measureHeader = (pane: HTMLElement, vertical: boolean): number | undefined => {
  const tabset = partsIn(pane, PART.tabset).at(0);

  if (!tabset) {
    return undefined;
  }

  const strip = ownPart(tabset, PART.tabset, PART.tabstrip);

  if (vertical) {
    return (strip?.offsetWidth ?? 0) + tabset.offsetWidth - tabset.clientWidth;
  }

  return (strip?.offsetHeight ?? 0) + tabset.offsetHeight - tabset.clientHeight;
};

/** What the panes of a split have to share: its own size less its splitters. */
const spaceForPanes = (group: HTMLElement, orientation: RowNode["orientation"]): number => {
  const sizeOf = (element: HTMLElement): number =>
    orientation === "row" ? element.offsetWidth : element.offsetHeight;

  return childParts(group, PART.splitter).reduce(
    (space, splitter) => space - sizeOf(splitter),
    sizeOf(group),
  );
};

type SplitMeasure = {
  context: DimensionContext;
  /** `-1` where a side-by-side split runs right to left, so a pointer moving right shrinks the pane before the boundary. */
  direction: -1 | 1;
  elements: Array<HTMLElement>;
  layout: SplitLayout;
  panes: Array<SplitPane>;
  /** Screen pixels per layout pixel along the split, under CSS `zoom` or a scale transform. */
  scale: number;
};

type MeasureOptions = {
  collapsedIds: ReadonlySet<string>;
  fitIds: ReadonlySet<string>;
  gutter: number;
  node: RowNode;
  tabsetMinSize: number;
};

const dimensionContext = (group: HTMLElement, size: number): DimensionContext => {
  const view = group.ownerDocument.defaultView;
  const root = group.ownerDocument.documentElement;

  return {
    fontSize: cssPixels(getComputedStyle(group).fontSize),
    rootFontSize: cssPixels(getComputedStyle(root).fontSize),
    size,
    viewportHeight: view?.innerHeight ?? 0,
    viewportWidth: view?.innerWidth ?? 0,
  };
};

/** What a collapsed pane opens to: it has no share of the split to yield from. */
const minimumOf = (child: LayoutChild, context: DimensionContext, tabsetMinSize: number): number =>
  child.min ? toPixels(child.min, context) : tabsetMinSize;

/** The size an expanded pane would collapse to: the one it declares, or its measured tab strip. */
const headerSizeOf = (
  child: LayoutChild,
  element: HTMLElement | undefined,
  context: DimensionContext,
): number => {
  if (child.type === "tabset" && child.collapsedSize) {
    return toPixels(child.collapsedSize, context);
  }

  return (element && measureHeader(element, false)) ?? 0;
};

/** The declared threshold, or half the way between the minimum and the collapsed size. */
const thresholdOf = (child: LayoutChild, context: DimensionContext, travel: number): number =>
  child.type === "tabset" && child.collapseThreshold
    ? toPixels(child.collapseThreshold, context)
    : Math.max(0, travel) / 2;

/** Every read a resize needs, taken once: a gesture then only does arithmetic and writes. */
const measureSplit = (
  group: HTMLElement,
  { collapsedIds, fitIds, gutter, node, tabsetMinSize }: MeasureOptions,
): SplitMeasure => {
  const horizontal = node.orientation === "row";
  const scales = layoutScale(group);
  const scale = horizontal ? scales.x : scales.y;
  const elements = childParts(group, PART.pane);

  const sizes = elements.map((element) => {
    const rect = element.getBoundingClientRect();

    return (horizontal ? rect.width : rect.height) / scale;
  });

  const context = dimensionContext(group, horizontal ? group.offsetWidth : group.offsetHeight);
  const collapsed = node.children.map((child) => collapsedIds.has(child.id));

  const minimums = yieldMinimums(
    node.children.map((child, index) => {
      if (collapsed[index] === true) {
        return 0;
      }

      return child.min
        ? toPixels(child.min, context)
        : (descendantMinSize(child, node.orientation, tabsetMinSize, gutter) ?? 0);
    }),
    sizes.reduce((sum, size, index) => sum + (collapsed[index] === true ? 0 : size), 0),
  );

  const panes = node.children.map((child, index): SplitPane => {
    const isCollapsed = collapsed[index] === true;
    const size = sizes[index] ?? 0;
    const min = isCollapsed ? minimumOf(child, context, tabsetMinSize) : (minimums[index] ?? 0);
    const header = isCollapsed ? size : headerSizeOf(child, elements[index], context);

    return {
      collapsed: isCollapsed,
      collapsedSize: header,
      collapseThreshold: thresholdOf(child, context, min - header),
      // A pane collapsed to fit stays that way until its split has room: a drag cannot open it.
      collapsible: isCollapsibleChild(node, child) && !fitIds.has(child.id),
      locked: child.enableResize === false,
      max: child.max ? toPixels(child.max, context) : Number.POSITIVE_INFINITY,
      min,
    };
  });

  return {
    context,
    direction: horizontal && getComputedStyle(group).direction === "rtl" ? -1 : 1,
    elements,
    layout: { collapsed, sizes },
    panes,
    scale,
  };
};

/**
 * Live sizes go on the pane's own `flex-grow` and `flex-basis`, which React
 * never renders, so removing them hands the split back to the model. Not
 * custom properties: those inherit, and one change restyles the whole subtree.
 */
const writeLayout = (measure: SplitMeasure, node: RowNode, layout: SplitLayout): void => {
  for (const [index, element] of measure.elements.entries()) {
    const size = layout.sizes[index] ?? 0;
    const collapsed = layout.collapsed[index] === true;

    // Collapsed before the gesture and again now: the model already sizes it.
    if (collapsed && measure.layout.collapsed[index] === true) {
      element.style.removeProperty("flex-grow");
      element.style.removeProperty("flex-basis");

      continue;
    }

    const child = node.children[index];
    const fixed = collapsed || child?.size !== undefined;
    // A pane collapsing to its strip sizes itself: the strip turns when it collapses, so its thickness is only an estimate until then.
    const ownSize = collapsed && !(child?.type === "tabset" && child.collapsedSize);

    element.style.setProperty("flex-grow", fixed ? "0" : String(size));
    element.style.setProperty("flex-basis", ownSize ? "auto" : `${fixed ? size : 0}px`);
  }
};

const clearLayout = (measure: SplitMeasure): void => {
  for (const element of measure.elements) {
    element.style.removeProperty("flex-grow");
    element.style.removeProperty("flex-basis");
  }
};

type SplitterValues = { max: number; min: number; now: number };

/**
 * Where the boundary after pane `boundary` is and how far it can go, as the
 * share of the split its pane takes, out of 100: what a window splitter
 * reports. The limits are where Home and End would take it.
 */
const splitterValues = (measure: SplitMeasure, boundary: number): SplitterValues | null => {
  const { sizes } = measure.layout;
  const total = sizes.reduce((sum, size) => sum + size, 0);

  if (total <= 0) {
    return null;
  }

  const share = (layout: ReadonlyArray<number>): number =>
    Math.round(((layout[boundary] ?? 0) / total) * 100);

  const shareAt = (delta: number): number =>
    share(resizeSplit(measure.panes, sizes, boundary, delta).sizes);

  return {
    max: shareAt(Number.POSITIVE_INFINITY),
    min: shareAt(Number.NEGATIVE_INFINITY),
    now: share(sizes),
  };
};

export {
  clearLayout,
  isCollapsibleChild,
  measureHeader,
  measureSplit,
  spaceForPanes,
  splitterValues,
  writeLayout,
};

export type { MeasureOptions, SplitMeasure, SplitterValues };
