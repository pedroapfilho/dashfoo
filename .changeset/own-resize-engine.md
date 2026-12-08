---
"@dashfoo/core": minor
"@dashfoo/react": minor
"@dashfoo/theme": minor
---

dashfoo owns split resizing. `react-resizable-panels` is no longer a dependency: the split is laid out by CSS from the model, a splitter drag writes sizes straight to the DOM with no React render, and the model changes once on release.

New in `@dashfoo/core`:

- Rows and tabsets take `size` (a definite length that holds when the split resizes) and `enableResize` (`false` locks the node). Tabsets take `collapsedSize` and `collapseThreshold`. `updateNodeAttributes` accepts all four.
- The builders take a number of pixels or a CSS length string for every length: `tabset(tabs, { size: "18rem", min: 160 })`. `toDimension` is that conversion on its own.
- Breaking: `adjustSplit` takes `children`, one `{ weight, size?, collapsed? }` per child of the row, where it took a `weights` array. It sets each child's weight, its definite size, and collapses or expands it in the same step.
- The resize math is public: `resizeSplit`, `settleSplit`, `collapseToFit`, `yieldMinimums`, `toPixels`, `fromPixels`, `toCssLength`, with the types `SplitPane`, `SplitLayout`, `SplitCommit`, `FitPane`, `DimensionContext`.

New in `@dashfoo/react`:

- Splitters are WAI-ARIA window splitters: focusable, named after the pane before them, with `aria-controls` and that pane's share in `aria-valuenow` (measured, with its limits, on the focused splitter). Arrow keys resize, `Home` and `End` go to the limits and collapse a collapsible pane there, `Enter` collapses or expands the pane before the splitter, and a double click shares the space of its two panes evenly.
- Dragging where two splitters meet resizes both splits. Horizontal splits follow the writing direction.
- An arrow key collapses a collapsible pane that is at its minimum and opens a collapsed one, whatever the drag threshold. `F6` and `Shift+F6` move focus between the splitters of a split.
- A drag always ends with what its last frame showed: a `pointercancel`, a lost capture or a release the page never saw commits that layout instead of reverting it.
- Past a limit the splitter carries `data-dashfoo-limit` (`left`, `right`, `up`, `down`) and the cursor points the only way it can still go.
- `resizePreview="splitter"` moves only the splitter during a drag and resizes on release. `onResize` reports the live pixel sizes on every frame.
- The splitter's hit area is the CSS variable `--dashfoo-splitter-hit`: `10px`, or `20px` on a coarse pointer.
- `DashfooHandle` gains `resize(nodeId, size)`, `closeTabset`, `moveTab` and `moveTabset`. `Delete` closes the focused tab. `className` and `id` are typed on `DashfooLayout`.
- Sizes are in the server-rendered HTML, so nothing shifts on hydration.

Breaking in `@dashfoo/react`:

- The attributes `react-resizable-panels` stamped are gone. Select splitters with `[data-dashfoo="splitter"]` instead of `[data-separator]`, a disabled one with `[data-dashfoo="splitter"][data-disabled]` instead of `[data-separator="disabled"]`, and a pane with `[data-dashfoo="pane"]` instead of `[data-panel]`.

  ```diff
  - [data-separator][aria-orientation="vertical"] { width: 8px; }
  + [data-dashfoo="splitter"][aria-orientation="vertical"] { width: 8px; }
  ```

- `data-dashfoo-snapped` and `data-dashfoo-snapping` are present or absent, no longer `="true"`.
- A row's flex direction comes from `[data-dashfoo="row"][data-orientation]` in `styles.css`, not from an inline style.
- A splitter drag commits one `adjustSplit`, including when it collapses or expands a tabset, where it used to commit a `setTabsetCollapsed`. Its weights keep the scale the row already used (`1 : 1` becomes `1.2 : 0.8`, not percentages).

Breaking in `@dashfoo/theme`:

- The skin's splitter rules select `[data-dashfoo="splitter"]`. Overrides written against `[data-separator]` no longer match; rename the selector as above.
