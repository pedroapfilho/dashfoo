import type { SnapConfig } from "@dashfoo/core";
import type { DashfooHandle } from "@dashfoo/react";
import { DashfooDragProvider, DashfooLayout, useExternalTabSource } from "@dashfoo/react";
import { Grid2x2, GripVertical, PanelsLeftBottom, Plus, RotateCcw } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { useMemo, useRef, useState } from "react";

import { Button, DemoStage } from "../components/demo-stage";
import { DropZoneOverlay } from "../components/drop-zone-overlay";
import { PlaceholderPanel } from "../components/placeholder-panel";
import { TablistSpaceBadge } from "../components/tablist-space-badge";
import { COMPACT, dockingModel } from "../models";
import type { WidgetDefinition } from "../widgets";
import { addWidget, createWidgetTab, WIDGETS } from "../widgets";

const WidgetCard = ({
  onAdd,
  widget,
}: {
  onAdd: (widget: WidgetDefinition) => void;
  widget: WidgetDefinition;
}): ReactNode => {
  const { ref } = useExternalTabSource({
    createTab: () => createWidgetTab(widget),
    label: widget.name,
  });

  const handleAdd = (): void => {
    onAdd(widget);
  };

  return (
    <div
      className="border-border-default text-foreground-secondary dark:border-border-inverse-subtle dark:bg-surface-inverse dark:text-foreground-pale flex shrink-0 cursor-grab touch-pan-x items-center gap-2 rounded-md border bg-white py-1.5 pr-1.5 pl-2.5 text-xs select-none md:touch-none"
      data-testid={`widget-${widget.component}`}
      ref={ref}
    >
      <GripVertical
        aria-hidden
        className="text-foreground-pale dark:text-foreground-subtle"
        size={14}
      />
      <widget.icon aria-hidden size={14} strokeWidth={1.75} />
      <span className="md:flex-1">{widget.name}</span>
      <button
        aria-label={`Add ${widget.name}`}
        className="text-foreground-disabled hover:bg-surface-muted hover:text-foreground-primary dark:text-foreground-muted dark:hover:bg-surface-raised-inverse dark:hover:text-foreground-inverse rounded p-1.5 transition-colors"
        onClick={handleAdd}
        type="button"
      >
        <Plus size={14} />
      </button>
    </div>
  );
};

const SNAP_OPTIONS = new Map<string, SnapConfig | undefined>([
  ["Off", undefined],
  ["Even", { divisions: "panels" }],
  ["Thirds", { divisions: 3 }],
  ["25%", { step: 25 }],
  ["50%", { step: 50 }],
]);

const renderSpaceBadge = (): ReactNode => <TablistSpaceBadge />;

const DockingPage = (): ReactNode => {
  const defaultModel = useMemo(() => dockingModel(), []);
  const layout = useRef<DashfooHandle>(null);
  const layoutContainer = useRef<HTMLDivElement>(null);
  const [showDropZones, setShowDropZones] = useState(true);
  const [edgeDocking, setEdgeDocking] = useState(true);
  const [snapKey, setSnapKey] = useState<string>("25%");

  const handleReset = (): void => {
    layout.current?.resetLayout();
  };

  const handleSnapChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    setSnapKey(event.target.value);
  };

  const handleToggleDropZones = (): void => {
    setShowDropZones((show) => !show);
  };

  const handleToggleEdgeDocking = (): void => {
    setEdgeDocking((on) => !on);
  };

  const handleAddWidget = (widget: WidgetDefinition): void => {
    addWidget(layout.current, widget);
  };

  return (
    <DemoStage
      actions={
        <>
          <label className="text-foreground-muted dark:text-foreground-disabled inline-flex items-center gap-1.5 text-xs">
            Snap
            <select
              className="border-border-default text-foreground-secondary dark:border-border-inverse-subtle dark:bg-surface-inverse dark:text-foreground-pale rounded-md border bg-white px-2 py-1.5 text-base sm:text-xs"
              onChange={handleSnapChange}
              value={snapKey}
            >
              {[...SNAP_OPTIONS.keys()].map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
          </label>
          <Button
            icon={<Grid2x2 size={14} />}
            onClick={handleToggleDropZones}
            pressed={showDropZones}
          >
            Drop zones
          </Button>
          <Button
            icon={<PanelsLeftBottom size={14} />}
            onClick={handleToggleEdgeDocking}
            pressed={edgeDocking}
          >
            Edge docking
          </Button>
          <Button icon={<RotateCcw size={14} />} onClick={handleReset}>
            Reset layout
          </Button>
        </>
      }
      description="Drag a tab onto another strip to stack it, toward a tabset edge to split, or to the very edge of the layout to dock it beside everything as a sidebar or bottom panel. Drag a whole tabset by its grip or the empty space in its header. Grow the dashboard from the widget list: drag a widget in (or add it with its button) and close its tab to remove it. While dragging, the drop-zone map paints every region and where a drop there would land."
      title="Docking & Widgets"
    >
      <DashfooDragProvider>
        <div className="flex h-full min-h-0 flex-col gap-3 md:flex-row">
          <aside
            aria-label="Widget list"
            className="flex shrink-0 gap-2 overflow-x-auto md:w-52 md:flex-col md:overflow-x-visible md:overflow-y-auto"
          >
            {WIDGETS.map((widget) => (
              <WidgetCard key={widget.component} onAdd={handleAddWidget} widget={widget} />
            ))}
          </aside>
          <div className="min-h-0 min-w-0 flex-1" ref={layoutContainer}>
            <DashfooLayout
              defaultModel={defaultModel}
              edgeDocking={edgeDocking}
              factory={PlaceholderPanel}
              ref={layout}
              renderTabsetToolbar={renderSpaceBadge}
              responsive={COMPACT}
              snap={SNAP_OPTIONS.get(snapKey)}
            />
          </div>
        </div>
        <DropZoneOverlay containerRef={layoutContainer} enabled={showDropZones} />
      </DashfooDragProvider>
    </DemoStage>
  );
};

export { DockingPage };
