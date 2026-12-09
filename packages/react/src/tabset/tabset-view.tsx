"use client";

import type { TabsetNode } from "@dashfoo/core";
import type { ReactNode } from "react";

import { useLayout } from "../layout/layout-store";

import { TabsetContent } from "./tabset-content";
import { TabsetOverflowMenu } from "./tabset-overflow-menu";
import { TabsetRenameInput } from "./tabset-rename-input";
import { TabsetRoot } from "./tabset-root";
import { useTabset } from "./tabset-store";
import { TabsetCloseButton, TabsetTab, TabsetTrigger } from "./tabset-tab";
import { TabsetTablist, TabsetTabStrip } from "./tabset-tablist";
import {
  TabsetCollapseButton,
  TabsetFloatButton,
  TabsetGrip,
  TabsetMaximizeButton,
  TabsetToolbar,
  useTabsetChrome,
} from "./tabset-toolbar";

const tabsetContent = <TabsetContent />;

const DefaultTabsetLayout = (): ReactNode => {
  const renderTabsetToolbar = useLayout((state) => state.renderTabsetToolbar);
  const tabLocation = useLayout((state) => state.tabLocation);
  const tabStripEnabled = useLayout((state) => state.tabStripEnabled);
  const node = useTabset((state) => state.node);
  const chrome = useTabsetChrome();

  const showToolbar = renderTabsetToolbar !== undefined || Object.values(chrome).some(Boolean);

  const strip = tabStripEnabled ? (
    <TabsetTabStrip>
      <TabsetTablist>
        {node.children.map((tab) => (
          <TabsetTab key={tab.id} tab={tab}>
            <TabsetTrigger />
            <TabsetRenameInput />
            <TabsetCloseButton />
          </TabsetTab>
        ))}
      </TabsetTablist>
      {showToolbar ? (
        <TabsetToolbar>
          <TabsetOverflowMenu />
          <TabsetGrip />
          {renderTabsetToolbar?.(node)}
          <TabsetFloatButton />
          <TabsetCollapseButton />
          <TabsetMaximizeButton />
        </TabsetToolbar>
      ) : null}
    </TabsetTabStrip>
  ) : null;

  return tabLocation === "bottom" ? (
    <>
      {tabsetContent}
      {strip}
    </>
  ) : (
    <>
      {strip}
      {tabsetContent}
    </>
  );
};

type TabsetViewProps = { node: TabsetNode };

/** One element for every render, so the root re-rendering does not render its parts: the store does, for what changed. */
const defaultTabsetLayout = <DefaultTabsetLayout />;

const TabsetView = ({ node }: TabsetViewProps): ReactNode => (
  <TabsetRoot node={node}>{defaultTabsetLayout}</TabsetRoot>
);

export { TabsetView };

export type { TabsetViewProps };
