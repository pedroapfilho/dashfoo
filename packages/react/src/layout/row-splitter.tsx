"use client";

import type { RowNode } from "@dashfoo/core";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { useLayoutEffect, useRef } from "react";

import { PART } from "../lib/parts";

import type { SplitterControl } from "./split-pointer";
import { equalizeSplit, registerSplitter, startSplitDrag, stepSplit } from "./split-pointer";

type RowSplitterProps = {
  control: SplitterControl;
  /** The DOM id of the pane before it, the one its value describes. */
  controls: string;
  disabled: boolean;
  /** The name of the pane before it, which the splitter is labelled with. */
  label: string | undefined;
  onToggleCollapse: () => void;
  orientation: RowNode["orientation"];
  /** The model's estimate of the share the pane before it holds, out of 100, for the markup the server renders. */
  value: number;
};

const extentOf = (splitter: HTMLElement, orientation: RowNode["orientation"]): number => {
  const row = splitter.parentElement;

  return (orientation === "row" ? row?.offsetWidth : row?.offsetHeight) ?? 0;
};

/**
 * The exact position and limits need a measurement, so they are written only
 * for the splitter that has focus, which is the one assistive technology reads.
 */
const describeSplitter = (splitter: HTMLElement, control: SplitterControl): void => {
  const values = control.describe();

  if (values) {
    splitter.setAttribute("aria-valuenow", String(values.now));
    splitter.setAttribute("aria-valuemin", String(values.min));
    splitter.setAttribute("aria-valuemax", String(values.max));
  }
};

/**
 * The WAI-ARIA window splitter: a focusable `separator` that reports the pane
 * before it. A splitter between side-by-side panes is itself vertical, which
 * is what `aria-orientation` names.
 */
const RowSplitter = ({
  control,
  controls,
  disabled,
  label,
  onToggleCollapse,
  orientation,
  value,
}: RowSplitterProps): ReactNode => {
  const elementRef = useRef<HTMLDivElement | null>(null);

  // React rewrites the estimate whenever the model changes; the focused splitter takes the measured value back.
  useLayoutEffect(() => {
    const element = elementRef.current;

    if (element?.ownerDocument.activeElement === element && element) {
      describeSplitter(element, control);
    }
  });

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button === 0 && !disabled) {
      startSplitDrag(event.currentTarget, event.nativeEvent);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || event.defaultPrevented) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      onToggleCollapse();
    } else if (
      stepSplit(event.currentTarget, event.key, extentOf(event.currentTarget, orientation))
    ) {
      event.preventDefault();
    }
  };

  const handleDoubleClick = (event: { currentTarget: HTMLDivElement }): void => {
    if (!disabled) {
      equalizeSplit(event.currentTarget);
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a focusable separator with a value is the ARIA window-splitter widget
    <div
      aria-controls={controls}
      aria-disabled={disabled || undefined}
      aria-label={label === undefined ? "Resize" : `Resize ${label}`}
      aria-orientation={orientation === "row" ? "vertical" : "horizontal"}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(value)}
      data-dashfoo={PART.splitter}
      data-disabled={disabled ? "" : undefined}
      onDoubleClick={handleDoubleClick}
      onFocus={(event) => {
        describeSplitter(event.currentTarget, control);
      }}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      ref={(element) => {
        elementRef.current = element;
        registerSplitter(element, control);
      }}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an `hr` would bring a border and margins into a headless part
      role="separator"
      tabIndex={disabled ? undefined : 0}
    />
  );
};

export { RowSplitter };
