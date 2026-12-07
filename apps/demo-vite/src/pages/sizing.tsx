import type { SplitResizeEvent } from "@dashfoo/react";
import { DashfooLayout } from "@dashfoo/react";
import { ArrowLeftRight, SeparatorVertical } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useMemo, useRef, useState } from "react";

import { Button, DemoStage } from "../components/demo-stage";
import { PlaceholderPanel } from "../components/placeholder-panel";
import { sizingModel } from "../models";

const SizingPage = (): ReactNode => {
  const defaultModel = useMemo(() => sizingModel(), []);
  const [preview, setPreview] = useState(false);
  const [rtl, setRtl] = useState(false);
  const readout = useRef<HTMLOutputElement>(null);

  // Written straight to the element: a state update per frame would re-render the layout the drag is avoiding.
  const handleResize = useCallback((event: SplitResizeEvent): void => {
    if (readout.current) {
      readout.current.textContent = `${event.rowId}: ${event.sizes.map((size) => `${Math.round(size)}px`).join(" · ")}`;
    }
  }, []);

  const handlePreviewToggle = (): void => {
    setPreview((value) => !value);
  };

  const handleDirectionToggle = (): void => {
    setRtl((value) => !value);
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
            {preview ? "Resize panes live" : "Preview the splitter"}
          </Button>
          <Button icon={<ArrowLeftRight size={14} />} onClick={handleDirectionToggle}>
            {rtl ? "Left to right" : "Right to left"}
          </Button>
        </>
      }
      description="Every size is declared on the model. The explorer is 240px and keeps that when the window resizes, the panel is 30% of its column, and the inspector is 18rem and locked. The explorer and the panel collapse when dragged past their minimum. Focus a splitter and use the arrow keys, Home, End and Enter; double-click one to share the space evenly; drag where two splitters meet to move both."
      title="Sizing"
    >
      <div className="flex h-full" dir={rtl ? "rtl" : "ltr"}>
        <DashfooLayout
          defaultModel={defaultModel}
          factory={PlaceholderPanel}
          onResize={handleResize}
          resizePreview={preview ? "splitter" : "panes"}
        />
      </div>
    </DemoStage>
  );
};

export { SizingPage };
