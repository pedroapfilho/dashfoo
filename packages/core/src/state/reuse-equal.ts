type JsonTree =
  | string
  | number
  | boolean
  | null
  | undefined
  | Array<JsonTree>
  | { [key: string]: JsonTree };

type JsonObject = Record<string, JsonTree>;

const isJsonArray = (value: JsonTree): value is Array<JsonTree> => Array.isArray(value);

const isJsonObject = (value: JsonTree): value is JsonObject =>
  typeof value === "object" && value !== null && !isJsonArray(value);

type NodesById = Map<string, JsonObject>;

const indexNodes = (tree: JsonTree, nodes: NodesById): NodesById => {
  if (isJsonArray(tree)) {
    for (const item of tree) {
      indexNodes(item, nodes);
    }
  } else if (isJsonObject(tree)) {
    if (typeof tree.id === "string") {
      nodes.set(tree.id, tree);
    }

    for (const value of Object.values(tree)) {
      indexNodes(value, nodes);
    }
  }

  return nodes;
};

/**
 * A node that is not where it was is looked up by id, so one that only moved
 * is still found. Where it was comes first: a document with a duplicate id
 * would otherwise compare one copy against the other and never be a no-op.
 */
const reuse = (previous: JsonTree, next: JsonTree, nodes: NodesById): JsonTree => {
  if (previous === next || typeof next !== "object" || next === null) {
    return next;
  }

  if (isJsonArray(next)) {
    const before = isJsonArray(previous) ? previous : undefined;
    const items = next.map((item, index) => reuse(before?.[index], item, nodes));

    return before?.length === items.length && items.every((item, index) => item === before[index])
      ? before
      : items;
  }

  const inPlace = isJsonObject(previous) && previous.id === next.id ? previous : undefined;
  const moved = typeof next.id === "string" ? nodes.get(next.id) : undefined;
  const before = inPlace ?? moved ?? {};
  const out: JsonObject = {};

  for (const [key, value] of Object.entries(next)) {
    out[key] = reuse(before[key], value, nodes);
  }

  const keys = new Set([...Object.keys(before), ...Object.keys(out)]);

  return [...keys].every((key) => out[key] === before[key]) ? before : out;
};

/**
 * `next` with every unchanged subtree swapped for `previous`'s own, and
 * `previous` itself when nothing changed. Compares the way `toJSON` would: key
 * order is immaterial and an `undefined` property is an absent one.
 */
const reuseEqual = <T extends JsonTree>(previous: T, next: T): T =>
  // SAFETY: the result is `previous` or a tree equal to `next`, and both are a T.
  // oxlint-disable-next-line typescript-eslint/no-unsafe-type-assertion -- as above
  reuse(previous, next, indexNodes(previous, new Map())) as T;

export { reuseEqual };
