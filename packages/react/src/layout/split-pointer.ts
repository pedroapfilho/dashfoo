import { flushSync } from "react-dom";

import { cssPixels } from "../lib/css-pixels";
import { childParts, closestPart, PART, partsIn } from "../lib/parts";

import type { SplitterValues } from "./split-measure";
import type { SplitMove } from "./split-move";
import type { SplitSession } from "./split-session";

type SplitterControl = {
  /** `null` while its split is not resizable. */
  begin: (splitter: HTMLElement) => SplitSession | null;
  /** The splitter's measured position and limits, or `null` while its split has no box or is mid-resize. */
  describe: () => SplitterValues | null;
  /** Whether the split could take the move, though it may have had nowhere to go. */
  move: (move: SplitMove) => boolean;
};

/** Splitters reach each other through their elements, so one press can move two splits. */
const controls = new WeakMap<Element, SplitterControl>();

const registerSplitter = (element: HTMLElement | null, control: SplitterControl): void => {
  if (element) {
    controls.set(element, control);
  }
};

const HIT_SIZE = "--dashfoo-splitter-hit";
const CROSSING = "data-dashfoo-crossing";
const FLOAT = '[data-dashfoo="float"]';

/**
 * The splitter of the other axis whose hit area the press also landed in, at
 * a corner or a T where two splits meet: dragging there moves both.
 */
const crossingSplitter = (splitter: HTMLElement, x: number, y: number): HTMLElement | undefined => {
  const layout = closestPart(splitter, PART.layout);

  if (!layout) {
    return undefined;
  }

  const float = splitter.closest(FLOAT);
  const reach = cssPixels(getComputedStyle(splitter).getPropertyValue(HIT_SIZE)) / 2;
  const axis = splitter.getAttribute("aria-orientation");

  return partsIn(layout, PART.splitter).find((candidate) => {
    if (
      candidate.getAttribute("aria-orientation") === axis ||
      Object.hasOwn(candidate.dataset, "disabled") ||
      // A floating panel sits over the docked layout: their splitters meet on screen, not in any split.
      candidate.closest(FLOAT) !== float ||
      closestPart(candidate, PART.layout) !== layout
    ) {
      return false;
    }

    const rect = candidate.getBoundingClientRect();

    return (
      x >= rect.left - reach &&
      x <= rect.right + reach &&
      y >= rect.top - reach &&
      y <= rect.bottom + reach
    );
  });
};

/**
 * Drives the sessions of one press. Pointer capture keeps the events, and the
 * splitter's cursor, on the splitter wherever the pointer goes; moves are
 * coalesced to one write per frame; the listeners exist only while it lasts.
 */
const startSplitDrag = (splitter: HTMLElement, event: PointerEvent, onEnd: () => void): void => {
  const crossing = crossingSplitter(splitter, event.clientX, event.clientY);

  const sessions = [splitter, crossing].flatMap((element) => {
    const session = element && controls.get(element)?.begin(element);

    return session ? [session] : [];
  });

  if (sessions.length === 0) {
    return;
  }

  // Keeps the press from selecting text or dragging an image the pointer crosses.
  event.preventDefault();

  // A press is not keyboard focus, whatever was focused before it.
  const focus: FocusOptions & { focusVisible: boolean } = {
    focusVisible: false,
    preventScroll: true,
  };

  splitter.focus(focus);
  splitter.setPointerCapture(event.pointerId);
  splitter.toggleAttribute(CROSSING, sessions.length > 1);

  const { clientX: startX, clientY: startY, pointerId } = event;
  const listening = new AbortController();
  let latest = { x: startX, y: startY };
  let frame: number | undefined;

  const flush = (): void => {
    frame = undefined;

    for (const session of sessions) {
      session.drag(session.horizontal ? latest.x - startX : latest.y - startY);
    }
  };

  const finish = (): void => {
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
    }

    flush();
    listening.abort();
    splitter.removeAttribute(CROSSING);

    if (splitter.hasPointerCapture(pointerId)) {
      splitter.releasePointerCapture(pointerId);
    }

    // Each commit renders before the next: a controlled layout reduces the second from the model the first produced.
    for (const session of sessions) {
      // oxlint-disable-next-line node/no-sync -- React's flushSync, not a blocking Node call
      flushSync(session.end);
    }

    onEnd();
  };

  const handleMove = (move: PointerEvent): void => {
    if (move.pointerId !== pointerId) {
      return;
    }

    // The release was missed, behind a native dialog or a context menu: this is a hover, not the drag.
    if (move.buttons === 0) {
      finish();

      return;
    }

    latest = { x: move.clientX, y: move.clientY };
    frame ??= requestAnimationFrame(flush);
  };

  const handleUp = (up: PointerEvent): void => {
    if (up.pointerId === pointerId) {
      latest = { x: up.clientX, y: up.clientY };
      finish();
    }
  };

  // The browser took the pointer and its position means nothing: keep what the last frame showed.
  const handleCancel = (cancel: PointerEvent): void => {
    if (cancel.pointerId === pointerId) {
      finish();
    }
  };

  const { signal } = listening;

  splitter.addEventListener("pointermove", handleMove, { signal });
  splitter.addEventListener("pointerup", handleUp, { signal });
  splitter.addEventListener("pointercancel", handleCancel, { signal });
  splitter.addEventListener("lostpointercapture", handleCancel, { signal });
};

/** A fraction of the split's own size, so a step feels the same in a sidebar and across a wide screen. */
const KEYBOARD_STEP = 0.05;
const KEYBOARD_STEP_MINIMUM = 8;

const TRAVEL_BY_KEY = new Map([
  ["ArrowDown", { horizontal: false, sign: 1 }],
  ["ArrowLeft", { horizontal: true, sign: -1 }],
  ["ArrowRight", { horizontal: true, sign: 1 }],
  ["ArrowUp", { horizontal: false, sign: -1 }],
]);

const FAR_BY_KEY = new Map<string, -1 | 1>([
  ["End", 1],
  ["Home", -1],
]);

const moveOf = (splitter: HTMLElement, key: string, extent: number): SplitMove | undefined => {
  const toward = FAR_BY_KEY.get(key);
  const arrow = TRAVEL_BY_KEY.get(key);
  // A splitter between side-by-side panes is itself vertical.
  const horizontal = splitter.getAttribute("aria-orientation") === "vertical";

  if (toward) {
    return { toward, type: "far" };
  }

  return arrow?.horizontal === horizontal
    ? {
        distance: arrow.sign * Math.max(KEYBOARD_STEP_MINIMUM, extent * KEYBOARD_STEP),
        type: "step",
      }
    : undefined;
};

/**
 * The window-splitter keys: arrows move the boundary a step, Home and End take
 * it as far as the panes allow. Returns whether it handled the key.
 */
const stepSplit = (splitter: HTMLElement, key: string, extent: number): boolean => {
  const move = moveOf(splitter, key, extent);

  return move !== undefined && controls.get(splitter)?.move(move) === true;
};

const equalizeSplit = (splitter: HTMLElement): void => {
  controls.get(splitter)?.move({ type: "equalize" });
};

/** F6 moves focus to the next splitter of the same split, Shift+F6 to the one before, around the ends. */
const cycleSplitter = (splitter: HTMLElement, backwards: boolean): boolean => {
  const row = splitter.parentElement;

  const siblings = row
    ? childParts(row, PART.splitter).filter((sibling) => sibling.tabIndex === 0)
    : [];

  const index = siblings.indexOf(splitter);
  const next = siblings.at((index + (backwards ? -1 : 1)) % siblings.length);

  if (index === -1 || !next || next === splitter) {
    return false;
  }

  next.focus({ preventScroll: true });

  return true;
};

export { cycleSplitter, equalizeSplit, registerSplitter, startSplitDrag, stepSplit };

export type { SplitterControl };
