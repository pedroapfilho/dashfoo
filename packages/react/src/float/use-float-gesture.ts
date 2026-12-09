"use client";

import type { Geometry } from "@dashfoo/core";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef } from "react";

import { isHTMLElement } from "../lib/dom";
import { startsOnControl } from "../lib/interactive";

import type { ResizeEdges, Scale, Size } from "./float-geometry";
import { clampToBounds, layoutScale, resizeRect, toLayoutRect } from "./float-geometry";

const TAP_SLOP = 4;

const releaseCapture = (panel: HTMLElement, pointerId: number): void => {
  if (panel.hasPointerCapture(pointerId)) {
    panel.releasePointerCapture(pointerId);
  }
};

const LIVE_PROPERTIES = ["translate", "width", "height", "will-change"];

const clearLive = (panel: HTMLElement): void => {
  for (const property of LIVE_PROPERTIES) {
    panel.style.removeProperty(property);
  }
};

/**
 * Never the `--dashfoo-float-*` properties React renders: those inherit, so each
 * write would restyle everything inside the float, and a value React also
 * renders goes stale when the host keeps the old geometry.
 */
const showLive = (panel: HTMLElement, { edges, latest, start }: Gesture): void => {
  panel.style.setProperty("translate", `${latest.left - start.left}px ${latest.top - start.top}px`);

  if (edges) {
    panel.style.setProperty("width", `${latest.width}px`);
    panel.style.setProperty("height", `${latest.height}px`);
  }
};

/**
 * `moved` and `latest` live here because they only mean anything mid-gesture.
 * `visible` is the size the clamp keeps on screen: the chip's own when minimized.
 * `scale` converts screen pixels to layout pixels under CSS `zoom` or a scale transform.
 */
type Gesture = {
  bounds: Size;
  edges: ResizeEdges | null;
  latest: Geometry;
  moved: boolean;
  pointerId: number;
  scale: Scale;
  start: Geometry;
  startX: number;
  startY: number;
  visible: Size | undefined;
};

type FloatGestureOptions = {
  editable: boolean;
  geometry: Geometry;
  minimized: boolean;
  onCommit: (geometry: Geometry) => void;
  onTap: () => void;
};

type FloatGestureHandlers = {
  onPointerCancel: (event: ReactPointerEvent) => void;
  onPointerDown: (event: ReactPointerEvent) => void;
  onPointerMove: (event: ReactPointerEvent) => void;
  onPointerUp: (event: ReactPointerEvent) => void;
};

type FloatGesture = {
  handlers: FloatGestureHandlers;
  ref: (element: HTMLElement | null) => void;
  startResize: (event: ReactPointerEvent, edges: ResizeEdges) => void;
};

type GestureStart = Pick<Gesture, "bounds" | "latest" | "scale" | "start" | "visible">;

/** Where a gesture starts, in layout pixels relative to the float layer. */
const measureGestureStart = (
  panel: HTMLElement,
  geometry: Geometry,
  minimized: boolean,
): GestureStart => {
  const parent = isHTMLElement(panel.offsetParent) ? panel.offsetParent : null;
  const scale = layoutScale(panel);
  const rect = toLayoutRect(panel.getBoundingClientRect(), parent?.getBoundingClientRect(), scale);
  const size = minimized ? { height: geometry.height, width: geometry.width } : rect;
  const start = { height: size.height, left: rect.left, top: rect.top, width: size.width };

  return {
    bounds: { height: parent?.clientHeight ?? 0, width: parent?.clientWidth ?? 0 },
    latest: start,
    scale,
    start,
    visible: minimized ? { height: rect.height, width: rect.width } : undefined,
  };
};

// shortcut: a hand-written pointer gesture instead of a dnd-kit draggable, upgrade once dnd-kit#2055 ships and Feedback allows a per-draggable overlay (ADR 0005)
const useFloatGesture = ({
  editable,
  geometry,
  minimized,
  onCommit,
  onTap,
}: FloatGestureOptions): FloatGesture => {
  const panelRef = useRef<HTMLElement | null>(null);
  const gestureRef = useRef<Gesture | null>(null);

  const setPanel = (element: HTMLElement | null): void => {
    panelRef.current = element;
  };

  const beginGesture = (event: ReactPointerEvent, edges: ResizeEdges | null): void => {
    const panel = panelRef.current;

    if (!panel || !editable) {
      return;
    }

    const prior = gestureRef.current;

    if (prior) {
      releaseCapture(panel, prior.pointerId);
      clearLive(panel);
    }

    const gesture: Gesture = {
      ...measureGestureStart(panel, geometry, minimized),
      edges,
      moved: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };

    gestureRef.current = gesture;

    if (gesture.edges) {
      panel.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent): void => {
    if (!startsOnControl(event.target, event.currentTarget)) {
      beginGesture(event, null);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent): void => {
    const gesture = gestureRef.current;

    if (!gesture || event.pointerId !== gesture.pointerId) {
      return;
    }

    gestureRef.current = null;

    const panel = panelRef.current;

    if (panel) {
      releaseCapture(panel, event.pointerId);
      clearLive(panel);
    }

    if (!gesture.moved) {
      onTap();

      return;
    }

    onCommit(gesture.latest);
  };

  const handlePointerMove = (event: ReactPointerEvent): void => {
    const gesture = gestureRef.current;
    const panel = panelRef.current;

    if (!gesture || !panel || event.pointerId !== gesture.pointerId) {
      return;
    }

    if (event.buttons === 0) {
      handlePointerUp(event);

      return;
    }

    const dx = (event.clientX - gesture.startX) / gesture.scale.x;
    const dy = (event.clientY - gesture.startY) / gesture.scale.y;

    if (!gesture.moved) {
      if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) <= TAP_SLOP) {
        return;
      }

      gesture.moved = true;

      if (!gesture.edges) {
        panel.setPointerCapture(gesture.pointerId);
        // A layer of its own for the move, so each frame composites instead of repainting the float.
        panel.style.setProperty("will-change", "translate");
      }
    }

    gesture.latest = gesture.edges
      ? resizeRect(gesture.start, gesture.edges, { x: dx, y: dy }, gesture.bounds)
      : clampToBounds(
          { ...gesture.start, left: gesture.start.left + dx, top: gesture.start.top + dy },
          gesture.bounds,
          gesture.visible,
        );

    showLive(panel, gesture);
  };

  const handlePointerCancel = (event: ReactPointerEvent): void => {
    const gesture = gestureRef.current;
    const panel = panelRef.current;

    if (!gesture || !panel || event.pointerId !== gesture.pointerId) {
      return;
    }

    gestureRef.current = null;
    releaseCapture(panel, event.pointerId);
    clearLive(panel);
  };

  return {
    handlers: {
      onPointerCancel: handlePointerCancel,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
    },
    ref: setPanel,
    startResize: beginGesture,
  };
};

export { useFloatGesture };

export type { FloatGesture, FloatGestureOptions };
