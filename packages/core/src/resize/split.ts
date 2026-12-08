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

/** How much a pane can still grow; a collapsed one only when it is the pane being opened. */
const roomOf = (pane: SplitPane | undefined, size: number, opening: boolean): number =>
  !pane || pane.locked || (pane.collapsed && !opening) ? 0 : Math.max(0, pane.max - size);

/** How far the boundary is asked to go: opening a collapsed pane takes it at least to its minimum, or nowhere. */
const travelOf = (nearest: SplitPane, size: number, delta: number): number => {
  const wanted = Math.abs(delta);

  if (!nearest.collapsed) {
    return wanted;
  }

  const opens = nearest.collapsible && !nearest.locked && wanted >= nearest.collapseThreshold;

  return opens ? Math.max(wanted, nearest.min - size) : 0;
};

/** A pane that can collapse is never shown smaller than its collapsed size: there it collapses, or stays. */
const floorOf = (pane: SplitPane): number =>
  pane.collapsible ? Math.max(pane.min, pane.collapsedSize) : pane.min;

type Given = { collapsed: boolean; freed: number };

/** What one pane gives up toward `remaining`: its spare room, or everything above its collapsed size when `pushed` past the threshold. */
const giveUp = (
  pane: SplitPane,
  size: number,
  { budget, pushed, remaining }: { budget: number; pushed: number; remaining: number },
): Given => {
  if (pane.locked || pane.collapsed) {
    return { collapsed: false, freed: 0 };
  }

  const drop = size - pane.collapsedSize;
  const spare = Math.max(0, size - floorOf(pane));

  // The threshold is about how far the pointer went, the budget about what the growing side can take.
  // A pane sitting on its strip collapses without giving anything up; one squeezed under it stays as it is.
  const collapses =
    pane.collapsible &&
    drop >= -EPSILON &&
    pushed > spare &&
    pushed - spare >= pane.collapseThreshold &&
    drop <= budget + EPSILON;

  return collapses
    ? { collapsed: true, freed: Math.max(0, drop) }
    : { collapsed: false, freed: Math.min(remaining, spare) };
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
  const unchanged: SplitLayout = {
    collapsed: panes.map((pane) => pane.collapsed),
    sizes: [...sizes],
  };

  const [before, after] = outwardFrom(boundary, panes.length);
  const [growers, shrinkers] = delta > 0 ? [before, after] : [after, before];
  const nearest = growers.at(0) ?? -1;
  const nearestPane = panes[nearest];

  // No travel is no change, even for a collapsed pane whose threshold is zero.
  if (!nearestPane || delta === 0) {
    return unchanged;
  }

  const sizeOf = (index: number): number => sizes[index] ?? 0;
  const roomAt = (index: number): number => roomOf(panes[index], sizeOf(index), index === nearest);
  const capacity = growers.reduce((sum, index) => sum + roomAt(index), 0);
  const travel = travelOf(nearestPane, sizeOf(nearest), delta);
  const wanted = Math.min(travel, capacity);
  const collapsed = [...unchanged.collapsed];
  const next = [...sizes];
  let freed = 0;

  for (const index of shrinkers) {
    const pane = panes[index];

    if (pane && wanted - freed > EPSILON) {
      const given = giveUp(pane, sizeOf(index), {
        budget: capacity - freed,
        pushed: travel - freed,
        remaining: wanted - freed,
      });

      next[index] = sizeOf(index) - given.freed;
      collapsed[index] = pane.collapsed || given.collapsed;
      freed += given.freed;
    }
  }

  const opening = nearestPane.collapsed;
  const opened = !opening || freed >= nearestPane.min - sizeOf(nearest) - EPSILON;

  const flipped = collapsed.some((value, index) => value !== unchanged.collapsed[index]);

  if ((freed <= EPSILON && !flipped) || !opened) {
    return unchanged;
  }

  let unplaced = freed;

  for (const index of growers) {
    const taken = Math.min(unplaced, roomAt(index));

    next[index] = sizeOf(index) + taken;
    unplaced -= taken;
  }

  collapsed[nearest] = false;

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

    // A pane whose collapsed size is no smaller than its minimum would make no room.
    if (
      pane.eligible &&
      !pane.collapsed &&
      pane.header !== undefined &&
      pane.header < pane.minimum
    ) {
      fitted.add(pane.id);
      required -= pane.minimum - pane.header;
      expanded -= 1;
    }
  }

  return fitted;
};

export { collapseToFit, floorOf, resizeSplit, yieldMinimums };

export type { FitPane, SplitLayout, SplitPane };
