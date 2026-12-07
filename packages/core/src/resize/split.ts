/** One child of a split, in pixels along the split's axis. */
type SplitPane = {
  /** Shown collapsed right now. */
  collapsed: boolean;
  collapsedSize: number;
  /** How far past `min` (or past `collapsedSize`, to expand) a drag goes before the pane flips. */
  collapseThreshold: number;
  collapsible: boolean;
  /** Never resized, directly or by a sibling pushing through it. */
  locked: boolean;
  max: number;
  min: number;
};

type SplitLayout = { collapsed: Array<boolean>; sizes: Array<number> };

const EPSILON = 0.001;

const outwardFrom = (boundary: number, count: number): [Array<number>, Array<number>] => {
  const before: Array<number> = [];
  const after: Array<number> = [];

  for (let index = boundary; index >= 0; index--) {
    before.push(index);
  }

  for (let index = boundary + 1; index < count; index++) {
    after.push(index);
  }

  return [before, after];
};

/**
 * Moves the boundary after pane `boundary` by `delta` pixels from `sizes`, the
 * layout the gesture started with, so a collapsed pane comes back when the
 * pointer does. Space moves nearest pane first and the total never changes.
 */
const resizeSplit = (
  panes: ReadonlyArray<SplitPane>,
  sizes: ReadonlyArray<number>,
  boundary: number,
  delta: number,
): SplitLayout => {
  const collapsed = panes.map((pane) => pane.collapsed);
  const unchanged: SplitLayout = { collapsed, sizes: [...sizes] };
  const [before, after] = outwardFrom(boundary, panes.length);
  const [growers, shrinkers] = delta > 0 ? [before, after] : [after, before];
  const nearest = growers.at(0);
  const nearestPane = nearest === undefined ? undefined : panes[nearest];

  if (delta === 0 || nearest === undefined || !nearestPane || shrinkers.length === 0) {
    return unchanged;
  }

  const sizeOf = (index: number): number => sizes[index] ?? 0;
  const expanding = nearestPane.collapsed;
  let wanted = Math.abs(delta);

  if (expanding) {
    if (!nearestPane.collapsible || nearestPane.locked || wanted < nearestPane.collapseThreshold) {
      return unchanged;
    }

    wanted = Math.max(wanted, nearestPane.min - sizeOf(nearest));
  }

  const roomOf = (index: number): number => {
    const pane = panes[index];

    if (!pane || pane.locked || (pane.collapsed && index !== nearest)) {
      return 0;
    }

    return Math.max(0, pane.max - sizeOf(index));
  };

  const capacity = growers.reduce((sum, index) => sum + roomOf(index), 0);
  wanted = Math.min(wanted, capacity);

  const next = [...sizes];
  let freed = 0;

  for (const index of shrinkers) {
    const pane = panes[index];
    const remaining = wanted - freed;

    if (remaining <= EPSILON) {
      break;
    }

    if (!pane || pane.locked || pane.collapsed) {
      continue;
    }

    const size = sizeOf(index);
    const spare = Math.max(0, size - pane.min);

    if (remaining <= spare) {
      next[index] = size - remaining;
      freed = wanted;
      break;
    }

    const collapses =
      pane.collapsible &&
      remaining - spare >= pane.collapseThreshold &&
      freed + size - pane.collapsedSize <= capacity + EPSILON;

    if (collapses) {
      next[index] = pane.collapsedSize;
      collapsed[index] = true;
      freed += size - pane.collapsedSize;
    } else {
      next[index] = size - spare;
      freed += spare;
    }
  }

  if (freed <= EPSILON || (expanding && freed < nearestPane.min - sizeOf(nearest) - EPSILON)) {
    return unchanged;
  }

  let unplaced = freed;

  for (const index of growers) {
    const taken = Math.min(unplaced, roomOf(index));
    next[index] = sizeOf(index) + taken;
    unplaced -= taken;
  }

  if (expanding) {
    collapsed[nearest] = false;
  }

  return { collapsed, sizes: next };
};

/**
 * Minimums a split is too small for give way in proportion, so its panes
 * always fit: each keeps `min / sum` of the space instead of overflowing.
 */
const yieldMinimums = (minimums: ReadonlyArray<number>, available: number): Array<number> => {
  const total = minimums.reduce((sum, minimum) => sum + minimum, 0);

  return total <= available || total === 0
    ? [...minimums]
    : minimums.map((minimum) => (minimum / total) * Math.max(0, available));
};

type FitPane = {
  /** Collapsed in the model, so it already takes only its header. */
  collapsed: boolean;
  /** Collapsible and expanded in the model, so it may collapse to make room. */
  eligible: boolean;
  /** Its size once collapsed, or `undefined` while that is not measured yet. */
  header: number | undefined;
  id: string;
  minimum: number;
};

/**
 * Which panes to show collapsed, though the model has them expanded, so the
 * minimums fit in `available`: last first, always leaving one expanded.
 */
const collapseToFit = (panes: ReadonlyArray<FitPane>, available: number): Set<string> => {
  const fitted = new Set<string>();
  let required = 0;
  let expanded = 0;

  for (const pane of panes) {
    required += pane.collapsed ? (pane.header ?? 0) : pane.minimum;
    expanded += pane.collapsed ? 0 : 1;
  }

  for (const pane of panes.toReversed()) {
    if (required <= available || expanded <= 1) {
      break;
    }

    if (pane.eligible && !pane.collapsed && pane.header !== undefined) {
      fitted.add(pane.id);
      required -= pane.minimum - pane.header;
      expanded -= 1;
    }
  }

  return fitted;
};

export { collapseToFit, resizeSplit, yieldMinimums };

export type { FitPane, SplitLayout, SplitPane };
