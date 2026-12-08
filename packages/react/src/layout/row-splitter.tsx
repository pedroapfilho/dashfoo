"use client";

import type { RowNode } from "@dashfoo/core";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { useLayoutEffect, useRef, useState } from "react";

import { PART } from "../lib/parts";

import type { SplitterValues } from "./split-measure";
import type { SplitterControl } from "./split-pointer";
import {
  cycleSplitter,
  equalizeSplit,
  registerSplitter,
  startSplitDrag,
  stepSplit,
} from "./split-pointer";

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

const sameValues = (a: SplitterValues | null, b: SplitterValues | null): boolean =>
  a?.max === b?.max && a?.min === b?.min && a?.now === b?.now;

/**
 * The exact position and limits need a measurement, so only the splitter that
 * has focus, the one assistive technology reads, carries them; the rest report
 * the model's estimate.
 */
const useMeasuredValues = (
  control: SplitterControl,
): {
  handleBlur: () => void;
  handleFocus: () => void;
  handleSettle: () => void;
  values: SplitterValues | null;
} => {
  const [values, setValues] = useState<SplitterValues | null>(null);
  const focused = useRef(false);

  // A split that cannot be measured right now keeps what it last reported.
  const measure = (): void => {
    const next = focused.current ? control.describe() : null;

    if (next) {
      setValues((current) => (sameValues(current, next) ? current : next));
    }
  };

  // After every commit, because any model change can move the boundary.
  useLayoutEffect(measure);

  return {
    handleBlur: () => {
      focused.current = false;
      setValues(null);
    },
    handleFocus: () => {
      focused.current = true;
      measure();
    },
    // A gesture that ends where it started commits nothing, so nothing else would measure again.
    handleSettle: measure,
    values,
  };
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
  const measured = useMeasuredValues(control);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button === 0 && !disabled && !event.defaultPrevented) {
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
      event.key === "F6"
        ? cycleSplitter(event.currentTarget, event.shiftKey)
        : stepSplit(event.currentTarget, event.key, extentOf(event.currentTarget, orientation))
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
      aria-valuemax={measured.values?.max ?? 100}
      aria-valuemin={measured.values?.min ?? 0}
      aria-valuenow={measured.values?.now ?? Math.round(value)}
      data-dashfoo={PART.splitter}
      data-disabled={disabled ? "" : undefined}
      onBlur={measured.handleBlur}
      onDoubleClick={handleDoubleClick}
      onFocus={measured.handleFocus}
      onKeyDown={handleKeyDown}
      onLostPointerCapture={measured.handleSettle}
      onPointerCancel={measured.handleSettle}
      onPointerDown={handlePointerDown}
      onPointerUp={measured.handleSettle}
      ref={(element) => {
        registerSplitter(element, control);
      }}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an `hr` would bring a border and margins into a headless part
      role="separator"
      tabIndex={disabled ? undefined : 0}
    />
  );
};

export { RowSplitter };
