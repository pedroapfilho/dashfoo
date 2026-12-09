import type { DragSubject, DropIntent, MeasuredTabset, Point } from "@dashfoo/core";
import { measureTabset, useDragSubject, useDropIntent } from "@dashfoo/react";
import type { ReactNode, RefObject } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ZoneCell } from "../lib/drop-zone-map";
import { buildZoneMap, cellKey, intentKey } from "../lib/drop-zone-map";

const DOCK_LABELS = {
  center: "stack",
  "split-bottom": "split ↓",
  "split-left": "split ←",
  "split-right": "split →",
  "split-top": "split ↑",
};

const measureTabsets = (container: HTMLElement): Array<MeasuredTabset> =>
  [...container.querySelectorAll<HTMLElement>('[data-dashfoo="tabset"]')].flatMap((element) => {
    const id = element.dataset.tabsetId;

    return id === undefined ? [] : [measureTabset(id, element)];
  });

type Under = "outside" | "strip" | "tabset";

/** The library resolves drops against the topmost element, so this does too. */
const underPointer = ({ x, y }: Point): Under => {
  const element = document.elementFromPoint(x, y);

  if (element?.closest('[data-dashfoo="tabstrip"]')) {
    return "strip";
  }

  return element?.closest('[data-dashfoo="tabset"]') ? "tabset" : "outside";
};

/** Written straight to the DOM: the follower moves every frame and nothing else in the drawing does. */
const placeFollower = (svg: SVGSVGElement, { x, y }: Point): void => {
  for (const line of svg.querySelectorAll('[data-follower="lines"] line')) {
    line.setAttribute("x1", String(x));
    line.setAttribute("y1", String(y));
  }

  svg.querySelector('[data-follower="pointer"]')?.setAttribute("transform", `translate(${x} ${y})`);
};

const centroid = (points: ReadonlyArray<Point>): Point => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
});

const svgPoints = (points: ReadonlyArray<Point>): string =>
  points.map((p) => `${p.x},${p.y}`).join(" ");

const hueOf = (tabsetIndex: number): number => (210 + tabsetIndex * 67) % 360;

const cellFill = (cell: ZoneCell, hue: number, highlighted: boolean): string =>
  highlighted
    ? `hsl(${hue} 70% 55% / 0.38)`
    : `hsl(${hue} 70% 55% / ${cell.kind === "slot" ? 0.16 : 0.09})`;

const chipText = (intent: DropIntent | null, noop: boolean): string | null => {
  if (intent === null) {
    return noop ? "no-op" : null;
  }

  if (intent.location !== "center") {
    return `${DOCK_LABELS[intent.location]} → ${intent.targetId}`;
  }

  const slot = intent.index === undefined ? "" : ` @ ${intent.index}`;

  return `stack${slot} → ${intent.targetId}`;
};

const ZonePolygon = ({
  cell,
  highlighted,
  hue,
}: {
  cell: ZoneCell;
  highlighted: boolean;
  hue: number;
}): ReactNode => {
  const center = centroid(cell.points);
  const label = cell.kind === "dock" ? DOCK_LABELS[cell.location] : String(cell.slotIndex);

  return (
    <g>
      <polygon
        fill={cellFill(cell, hue, highlighted)}
        points={svgPoints(cell.points)}
        stroke={`hsl(${hue} 70% 50% / 0.55)`}
        strokeDasharray={highlighted ? "5 3" : undefined}
        strokeWidth={highlighted ? 1.5 : 0.75}
      />
      <text
        fill={`hsl(${hue} 60% 45%)`}
        fontSize={10}
        paintOrder="stroke"
        textAnchor="middle"
        x={center.x}
        y={center.y + 3}
      >
        {label}
      </text>
    </g>
  );
};

type Measured = { list: Array<MeasuredTabset>; subject: DragSubject };

/**
 * What the pointer is over, re-rendering only when that changes. The follower
 * is placed from the same frame callback and again after every render, since a
 * render replaces the lines it draws.
 */
const usePointerFollower = (svg: RefObject<SVGSVGElement | null>): Under | null => {
  const [under, setUnder] = useState<Under | null>(null);
  const pointer = useRef<Point | null>(null);

  useEffect(() => {
    let frame = 0;

    const handlePointerMove = (event: PointerEvent): void => {
      pointer.current = { x: event.clientX, y: event.clientY };

      if (frame === 0) {
        frame = requestAnimationFrame(() => {
          frame = 0;

          if (pointer.current) {
            setUnder(underPointer(pointer.current));

            if (svg.current) {
              placeFollower(svg.current, pointer.current);
            }
          }
        });
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { capture: true });

    return () => {
      window.removeEventListener("pointermove", handlePointerMove, { capture: true });

      if (frame !== 0) {
        cancelAnimationFrame(frame);
      }
    };
  }, [svg]);

  useLayoutEffect(() => {
    if (svg.current && pointer.current) {
      placeFollower(svg.current, pointer.current);
    }
  });

  return under;
};

const useMeasuredTabsets = (
  containerRef: RefObject<HTMLElement | null>,
  subject: DragSubject | null,
): Array<MeasuredTabset> | null => {
  const [measured, setMeasured] = useState<Measured | null>(null);

  useEffect(() => {
    if (subject === null) {
      return undefined;
    }

    const container = containerRef.current;

    if (!container) {
      return undefined;
    }

    const measure = (): void => {
      setMeasured({ list: measureTabsets(container), subject });
    };

    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, subject]);

  return measured?.subject === subject ? measured.list : null;
};

const LINE_COLOR = "hsl(210 80% 55% / 0.6)";

/** Rendered without the pointer's position: `placeFollower` owns it. */
const PointerFollower = ({
  chip,
  polygon,
}: {
  chip: string | null;
  polygon: Array<Point> | null;
}): ReactNode => (
  <>
    {polygon ? (
      <g data-follower="lines">
        {polygon.map((vertex, index) => (
          <line key={index} stroke={LINE_COLOR} strokeDasharray="4 4" x2={vertex.x} y2={vertex.y} />
        ))}
        {polygon.map((vertex, index) => (
          <circle cx={vertex.x} cy={vertex.y} fill="var(--color-drop-zone)" key={index} r={2.5} />
        ))}
      </g>
    ) : null}
    <g data-follower="pointer">
      {polygon ? <circle fill="var(--color-drop-zone)" r={3.5} /> : null}
      {chip === null ? null : (
        <text
          className="fill-illustration-ink dark:fill-illustration-inverse"
          fontSize={11}
          paintOrder="stroke"
          x={16}
          y={-12}
        >
          {chip}
        </text>
      )}
    </g>
  </>
);

const DropZoneDrawing = ({
  cells,
  hues,
  intent,
}: {
  cells: Array<ZoneCell>;
  hues: Map<string, number>;
  intent: DropIntent | null;
}): ReactNode => {
  const svg = useRef<SVGSVGElement>(null);
  const under = usePointerFollower(svg);
  const activeKey = intent === null ? null : intentKey(intent, under === "strip");

  const activePolygon =
    activeKey === null ? null : (cells.find((cell) => cellKey(cell) === activeKey)?.points ?? null);

  return (
    <svg
      aria-hidden
      className="pointer-events-none fixed inset-0 z-9998 size-full"
      data-testid="drop-zone-overlay"
      ref={svg}
    >
      {cells.map((cell) => (
        <ZonePolygon
          cell={cell}
          highlighted={cellKey(cell) === activeKey}
          hue={hues.get(cell.tabsetId) ?? hueOf(0)}
          key={cellKey(cell)}
        />
      ))}
      {under === null ? null : (
        <PointerFollower
          chip={chipText(intent, intent === null && under !== "outside")}
          polygon={activePolygon}
        />
      )}
    </svg>
  );
};

const DropZoneOverlay = ({
  containerRef,
  enabled,
}: {
  containerRef: RefObject<HTMLElement | null>;
  enabled: boolean;
}): ReactNode => {
  const subject = useDragSubject();
  const intent = useDropIntent();
  const dragging = enabled && subject !== null;
  const tabsets = useMeasuredTabsets(containerRef, enabled ? subject : null);

  const cells = useMemo(
    () => (tabsets && subject ? buildZoneMap(subject, tabsets) : []),
    [subject, tabsets],
  );

  const hues = useMemo(
    () => new Map((tabsets ?? []).map((tabset, index) => [tabset.id, hueOf(index)])),
    [tabsets],
  );

  if (!dragging || !tabsets || typeof document === "undefined") {
    return null;
  }

  return createPortal(<DropZoneDrawing cells={cells} hues={hues} intent={intent} />, document.body);
};

export { DropZoneOverlay };
