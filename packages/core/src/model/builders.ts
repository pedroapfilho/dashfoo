import { warn } from "../lib/warn";

import { createNodeId } from "./ids";
import { clampSelected } from "./invariants";
import { DEFAULT_WEIGHT, dimensionSchema } from "./schema";
import type {
  Dashfoo,
  Dimension,
  FloatNode,
  Geometry,
  GlobalAttributes,
  Json,
  RowNode,
  SnapConfig,
  TabNode,
  TabsetNode,
} from "./schema";
import { findDuplicateIds } from "./tree";

/** A bare number is pixels; a string is a CSS length such as `"30%"` or `"18rem"`. */
type DimensionInput = number | string | Dimension;

const DIMENSION_PATTERN = /^(?<value>-?\d*\.?\d+)(?<unit>px|%|em|rem|vh|vw)$/v;

const toDimension = (input: DimensionInput): Dimension => {
  if (typeof input === "number") {
    return { unit: "px", value: input };
  }

  if (typeof input !== "string") {
    return input;
  }

  const groups = DIMENSION_PATTERN.exec(input.trim())?.groups;
  const parsed = dimensionSchema.safeParse({ unit: groups?.unit, value: Number(groups?.value) });

  if (!parsed.success) {
    throw new Error(`[dashfoo] "${input}" is not a size: use a number or px, %, em, rem, vh or vw`);
  }

  return parsed.data;
};

type SizingOptions = {
  max?: DimensionInput;
  min?: DimensionInput;
  size?: DimensionInput;
};

const SIZING_KEYS = ["max", "min", "size"] as const;

const sizingOf = (
  options: SizingOptions,
): Partial<Record<(typeof SIZING_KEYS)[number], Dimension>> =>
  Object.fromEntries(
    SIZING_KEYS.flatMap((key) => {
      const value = options[key];

      return value === undefined ? [] : [[key, toDimension(value)]];
    }),
  );

type TabOptions = {
  config?: Json;
  enableClose?: boolean;
  enableDrag?: boolean;
  enableRename?: boolean;
  id?: string;
};

const tab = (component: string, name: string, options: TabOptions = {}): TabNode => ({
  component,
  name,
  type: "tab",
  ...options,
  id: options.id ?? component,
});

type TabsetOptions = SizingOptions & {
  collapsed?: boolean;
  collapsedSize?: DimensionInput;
  collapseThreshold?: DimensionInput;
  collapsible?: boolean;
  enableClose?: boolean;
  enableDrag?: boolean;
  enableMaximize?: boolean;
  enableResize?: boolean;
  id?: string;
  name?: string;
  selected?: number;
  weight?: number;
};

const tabset = (children: Array<TabNode>, options: TabsetOptions = {}): TabsetNode => {
  const { collapsedSize, collapseThreshold, max: _max, min: _min, size: _size, ...rest } = options;

  const built: TabsetNode = {
    children,
    type: "tabset",
    ...rest,
    ...sizingOf(options),
    id: options.id ?? createNodeId("tabset"),
    selected: clampSelected(children.length, options.selected ?? 0),
    weight: options.weight ?? DEFAULT_WEIGHT,
  };

  if (collapsedSize !== undefined) {
    built.collapsedSize = toDimension(collapsedSize);
  }

  if (collapseThreshold !== undefined) {
    built.collapseThreshold = toDimension(collapseThreshold);
  }

  return built;
};

type RowOptions = SizingOptions & {
  enableResize?: boolean;
  id?: string;
  orientation?: RowNode["orientation"];
  snap?: SnapConfig;
  weight?: number;
};

const row = (children: RowNode["children"], options: RowOptions = {}): RowNode => {
  const { max: _max, min: _min, size: _size, ...rest } = options;

  return {
    children,
    type: "row",
    ...rest,
    ...sizingOf(options),
    id: options.id ?? createNodeId("row"),
    orientation: options.orientation ?? "row",
    weight: options.weight ?? DEFAULT_WEIGHT,
  };
};

type FloatOptions = {
  id?: string;
  name?: string;
};

const floatNode = (layout: RowNode, geometry: Geometry, options: FloatOptions = {}): FloatNode => ({
  geometry,
  layout,
  type: "float",
  ...options,
  id: options.id ?? createNodeId("float"),
});

type ModelOptions = {
  activeTabsetId?: string;
  floats?: Array<FloatNode>;
  global?: GlobalAttributes;
  maximizedTabsetId?: string;
};

const model = (layout: RowNode, options: ModelOptions = {}): Dashfoo => {
  const built: Dashfoo = {
    layout,
    version: 1,
    ...options,
    floats: options.floats ?? [],
    global: options.global ?? {},
  };

  const duplicates = findDuplicateIds(built);

  if (duplicates.length > 0) {
    warn(
      `builder produced duplicate node ids: ${duplicates.join(", ")}. Pass explicit ids when reusing a component`,
    );
  }

  return built;
};

export { floatNode, model, row, tab, tabset, toDimension };

export type { DimensionInput, FloatOptions, ModelOptions, RowOptions, TabOptions, TabsetOptions };
