import { z } from "zod";

/** Weights are relative shares of a row, not percentages. */
const DEFAULT_WEIGHT = 1;

/** The title of a float that has no `name`, and the base new floats are numbered from. */
const DEFAULT_FLOAT_NAME = "Panel";

type Json = string | number | boolean | null | Array<Json> | { [key: string]: Json };

const jsonValueSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const unitSchema = z.enum(["px", "%", "em", "rem", "vh", "vw"]);
const orientationSchema = z.enum(["row", "column"]);

/** Which tab takes over when the selected one leaves its tabset. */
const selectOnRemoveSchema = z.enum(["neighbor", "recent"]);

const dimensionSchema = z.object({
  unit: unitSchema,
  value: z.number(),
});

const snapSchema = z.object({
  divisions: z.union([z.number().positive(), z.literal("panels")]).optional(),
  step: z.number().min(0).optional(),
  threshold: z.number().positive().optional(),
});

const tabNodeSchema = z.object({
  component: z.string(),
  config: jsonValueSchema.optional(),
  enableClose: z.boolean().optional(),
  enableDrag: z.boolean().optional(),
  enableRename: z.boolean().optional(),
  id: z.string(),
  name: z.string(),
  type: z.literal("tab"),
});

/** Shape only: `normalize` clamps `selected` into the strip, as it owns every cross-field invariant. */
const tabsetNodeSchema = z.object({
  children: z.array(tabNodeSchema),
  /** Shrunk to its tab strip; `weight` keeps the share it expands back to. */
  collapsed: z.boolean().optional(),
  /** Its size while collapsed; without one it shrinks to its tab strip. */
  collapsedSize: dimensionSchema.optional(),
  /** How far past `min` a drag goes before it collapses; half the way to the collapsed size by default. */
  collapseThreshold: dimensionSchema.optional(),
  collapsible: z.boolean().optional(),
  enableClose: z.boolean().optional(),
  enableDrag: z.boolean().optional(),
  enableMaximize: z.boolean().optional(),
  /** When false no splitter resizes it, directly or by pushing through a sibling. */
  enableResize: z.boolean().optional(),
  id: z.string(),
  max: dimensionSchema.optional(),
  min: dimensionSchema.optional(),
  name: z.string().optional(),
  selected: z.number().int(),
  /** Tab ids, most recently selected first. Kept only under `tabSetSelectOnRemove: "recent"`. */
  selectionHistory: z.array(z.string()).optional(),
  /** A definite size it keeps when its row resizes; siblings without one share the rest by `weight`. */
  size: dimensionSchema.optional(),
  type: z.literal("tabset"),
  weight: z.number().default(DEFAULT_WEIGHT),
});

/** The getter's explicit return type is required: without it, TS7023. */
const rowNodeSchema = z.object({
  get children(): z.ZodArray<z.ZodUnion<[typeof rowNodeSchema, typeof tabsetNodeSchema]>> {
    return z.array(z.union([rowNodeSchema, tabsetNodeSchema]));
  },
  enableResize: z.boolean().optional(),
  id: z.string(),
  max: dimensionSchema.optional(),
  min: dimensionSchema.optional(),
  orientation: orientationSchema,
  size: dimensionSchema.optional(),
  snap: snapSchema.optional(),
  type: z.literal("row"),
  weight: z.number().default(DEFAULT_WEIGHT),
});

type RowNode = z.infer<typeof rowNodeSchema>;

type RowNodeInput = z.input<typeof rowNodeSchema>;

const geometrySchema = z.object({
  height: z.number(),
  left: z.number(),
  top: z.number(),
  width: z.number(),
});

type Geometry = z.infer<typeof geometrySchema>;

/** Where a float opens when nothing measured it, and the largest size a lifted tabset keeps. */
const DEFAULT_FLOAT_GEOMETRY: Geometry = { height: 360, left: 80, top: 80, width: 480 };

const floatNodeSchema = z.object({
  geometry: geometrySchema,
  id: z.string(),
  layout: rowNodeSchema,

  minimized: z.boolean().optional(),
  name: z.string().optional(),
  type: z.literal("float"),
});

const globalAttributesSchema = z.object({
  enableSplitDock: z.boolean().optional(),
  enableSplitResize: z.boolean().optional(),
  snap: snapSchema.optional(),
  splitterSize: z.number().optional(),
  tabEnableClose: z.boolean().optional(),
  tabEnableDrag: z.boolean().optional(),
  tabEnableRename: z.boolean().optional(),
  tabLocation: z.enum(["top", "bottom"]).optional(),
  tabSetEnableMaximize: z.boolean().optional(),
  tabSetEnableTabStrip: z.boolean().optional(),
  tabSetMinSize: z.number().optional(),
  tabSetSelectOnRemove: selectOnRemoveSchema.optional(),
});

const dashfooSchema = z.object({
  activeTabsetId: z.string().optional(),
  floats: z.array(floatNodeSchema).default(() => []),
  global: globalAttributesSchema,
  layout: rowNodeSchema,
  maximizedTabsetId: z.string().optional(),
  version: z.literal(1),
});

type Unit = z.infer<typeof unitSchema>;

type Orientation = z.infer<typeof orientationSchema>;

type Dimension = z.infer<typeof dimensionSchema>;

type SelectOnRemove = z.infer<typeof selectOnRemoveSchema>;

type SnapConfig = z.infer<typeof snapSchema>;

type TabNode = z.infer<typeof tabNodeSchema>;

type TabsetNode = z.infer<typeof tabsetNodeSchema>;

type FloatNode = z.infer<typeof floatNodeSchema>;

type GlobalAttributes = z.infer<typeof globalAttributesSchema>;

type Dashfoo = z.infer<typeof dashfooSchema>;

/** The loose shape `dashfooSchema` accepts: `weight` and `floats` may be omitted. */
type DashfooInput = z.input<typeof dashfooSchema>;

type Node = RowNode | TabsetNode | TabNode;

export {
  dashfooSchema,
  DEFAULT_FLOAT_GEOMETRY,
  DEFAULT_FLOAT_NAME,
  DEFAULT_WEIGHT,
  dimensionSchema,
  floatNodeSchema,
  geometrySchema,
  globalAttributesSchema,
  jsonValueSchema,
  orientationSchema,
  rowNodeSchema,
  selectOnRemoveSchema,
  snapSchema,
  tabNodeSchema,
  tabsetNodeSchema,
  unitSchema,
};

export type {
  Dashfoo,
  DashfooInput,
  Dimension,
  FloatNode,
  Geometry,
  GlobalAttributes,
  Json,
  Node,
  Orientation,
  RowNode,
  RowNodeInput,
  SelectOnRemove,
  SnapConfig,
  TabNode,
  TabsetNode,
  Unit,
};
