import { assertNever } from "../lib/assert-never";
import type { Dimension } from "../model/schema";

/** What a length is measured against: `size` is the split a percentage refers to. */
type DimensionContext = {
  fontSize: number;
  rootFontSize: number;
  size: number;
  viewportHeight: number;
  viewportWidth: number;
};

const pixelsPerUnit = (unit: Dimension["unit"], context: DimensionContext): number => {
  switch (unit) {
    case "%": {
      return context.size / 100;
    }

    case "em": {
      return context.fontSize;
    }

    case "px": {
      return 1;
    }

    case "rem": {
      return context.rootFontSize;
    }

    case "vh": {
      return context.viewportHeight / 100;
    }

    case "vw": {
      return context.viewportWidth / 100;
    }

    default: {
      return assertNever(unit);
    }
  }
};

const toPixels = (dimension: Dimension, context: DimensionContext): number =>
  dimension.value * pixelsPerUnit(dimension.unit, context);

const PRECISION = 100;

/** Two decimals: enough for a pixel on any screen, and a saved model stays readable. */
const fromPixels = (
  pixels: number,
  unit: Dimension["unit"],
  context: DimensionContext,
): Dimension => {
  const scale = pixelsPerUnit(unit, context);

  return { unit, value: scale > 0 ? Math.round((pixels / scale) * PRECISION) / PRECISION : 0 };
};

const toCssLength = (dimension: Dimension): string => `${dimension.value}${dimension.unit}`;

export { fromPixels, toCssLength, toPixels };

export type { DimensionContext };
