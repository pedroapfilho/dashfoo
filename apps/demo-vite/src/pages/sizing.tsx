import type { ResizePreview, SplitResizeEvent } from "@dashfoo/react";
import { DashfooLayout } from "@dashfoo/react";
import { ArrowLeftRight, SeparatorVertical } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useMemo, useRef, useState } from "react";

import { Button, DemoStage } from "../components/demo-stage";
import { PlaceholderPanel } from "../components/placeholder-panel";
import { sizingModel } from "../models";

const describeResize = (event: SplitResizeEvent): string =>
  `${event.rowId}: ${event.sizes.map((size) => `${Math.round(size)}px`).join(" · ")}`;

const PREVIEW = {
  panes: { label: "Preview the splitter", next: "splitter" },
  splitter: { label: "Resize panes live", next: "panes" },
} as const;

const DIRECTION = {
  ltr: { label: "Right to left", next: "rtl" },
  rtl: { label: "Left to right", next: "ltr" },
} as const;

const SizingPage = (): ReactNode => {
  const defaultModel = useMemo(() => sizingModel(), []);
  const [preview, setPreview] = useState<ResizePreview>("panes");
  const [direction, setDirection] = useState<"ltr" | "rtl">("ltr");
  const readout = useRef<HTMLOutputElement>(null);

  // Written straight to the element: a state update per frame would re-render the layout the drag is avoiding.
  const handleResize = useCallback((event: SplitResizeEvent): void => {
    readout.current?.replaceChildren(describeResize(event));
  }, []);

  const handlePreviewToggle = (): void => {
    setPreview((value) => PREVIEW[value].next);
  };

  const handleDirectionToggle = (): void => {
    setDirection((value) => DIRECTION[value].next);
  };

  return (
    <DemoStage
      actions={
        <>
          <output
            className="text-foreground-muted dark:text-foreground-disabled font-mono text-xs"
            data-testid="resize-readout"
            ref={readout}
          />
          <Button icon={<SeparatorVertical size={14} />} onClick={handlePreviewToggle}>
            {PREVIEW[preview].label}
          </Button>
          <Button icon={<ArrowLeftRight size={14} />} onClick={handleDirectionToggle}>
            {DIRECTION[direction].label}
          </Button>
        </>
      }
      description="Every size is declared on the model. The explorer is 240px and keeps that when the window resizes, the panel is 30% of its column, and the inspector is 18rem and locked. The explorer and the panel collapse when dragged past their minimum. Focus a splitter and use the arrow keys, Home, End and Enter; double-click one to share the space evenly; drag where two splitters meet to move both."
      title="Sizing"
    >
      <div className="flex h-full" dir={direction}>
        <DashfooLayout
          defaultModel={defaultModel}
          factory={PlaceholderPanel}
          onResize={handleResize}
          resizePreview={preview}
        />
      </div>
    </DemoStage>
  );
};

export { SizingPage };
