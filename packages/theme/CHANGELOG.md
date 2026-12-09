# @dashfoo/theme

## 0.5.0

### Minor Changes

- c2f044d: dashfoo owns split resizing. `react-resizable-panels` is no longer a dependency: the split is laid out by CSS from the model, a splitter drag writes sizes straight to the DOM with no React render, and the model changes once on release.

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

### Patch Changes

- 79be6bc: Tabs keep to one line instead of wrapping when a strip runs out of room: a long name truncates with an ellipsis and carries the full name in its `title`, the theme caps a tab at `16rem`, the overflow menu scrolls past `20rem` and truncates long entries, and the drag preview chip truncates its label. Panel titles break long unbroken strings instead of overflowing.
- 79be6bc: The tab overflow menu fades and scales in from its trigger over 125ms; under reduced motion it only fades.
- 79be6bc: The theme behaves like a native control surface on touch devices: hover styles apply only to a hover-capable fine pointer, so they no longer stick after a tap; controls drop the tap highlight, skip the double-tap delay, show a pressed state, and no longer select their label on long-press; and rename inputs use a 16px font on coarse pointers so iOS does not zoom the page.

## 0.4.0

### Minor Changes

- c4232fc: The skin styles the new `[data-dashfoo="tabset-collapse"]` toolbar button like the other tabset controls.
- 5f14f03: Dashboards can span windows.

  - `onTearOff` on `DashfooLayout` / `Layout.Root` is called when a tab or tabset is released outside the window, with a standalone model of that node, the release point in screen pixels and the source tabset's size. Returning `true` removes it with the new `tearOff` action. The drag preview carries `data-tear-off` while a release would tear off.
  - `dragGroup` lets layouts exchange tabs and tabsets by drag, including layouts portaled into popup windows and layouts in other browser tabs of the same origin. The receiver records the new `transferIn` action and the source `transferOut`. Tab ids must be unique within the group. Mouse drags in a grouped layout use the browser's drag and drop; `dragGroupScope: "app"` keeps a layout's drags within its copy of the app.
  - Core adds `standaloneModel(model, nodeId)` and a `foreign` option on `resolveDropIntent`, so a node from another document that shares a tabset id is not a self-drop.
  - A float's tabsets keep their grips, so dragging one out docks it anywhere. `DashfooHandle` gains `floatTabset` and `setFloatMinimized`.
  - An empty layout still takes drops: docking actions that target an empty main layout's row id seed a tabset there, and `Layout.Rows` renders a `[data-dashfoo="layout-empty"]` drop target.
  - The theme styles the tear-off chip: a dashed border and a "new window" hint.
  - Layouts rendered into another window read that window: `vh`/`vw`/`em` panel sizes, float placement, drop hit testing and the overflow menu's outside click.

## 0.3.0

### Minor Changes

- f501d92: The skin sizes the minimized chip from `--dashfoo-chip-width` and `--dashfoo-chip-height`, the same vars the structural clamp reads, so the chip stays fully on screen. A float you can't edit no longer shows a grab cursor on its title bar. The skin also stops repeating declarations that `@dashfoo/react/styles.css` already sets, so a stale copy can't override a structural change. `DASHFOO_THEME_VERSION` now reports the package version; it was always `"0.0.0"`. The unused `tabset-grip-label` rule is gone.

## 0.2.4

### Patch Changes

- 360e984: Bump runtime dependency ranges to the current non-major line.

## 0.2.3

### Patch Changes

- f22592b: Prepare the early-adopter release: restore persistence after hydration, contain
  storage failures, forward compound refs on React 18 and 19, and correct closable
  tab accessibility. Panel bodies now provide a keyboard scroll target. The core
  parseModel boundary accepts unknown input as documented.

  Refresh examples, API guidance, the landing demo, and the hosted showcase. Add
  standalone package consumers, browser and accessibility gates, and launch assets.

  Improve the light theme’s muted text contrast on tab strips.

  Keep container observation active in React 18 StrictMode and preserve nested panel state across ordinary responsive breakpoint changes.

  Keep restored floats within a narrower viewport without modifying their saved geometry.

## 0.2.2

### Patch Changes

- aaeaf21: Ship unminified ESM so downstream bundlers (Vite/esbuild dep pre-bundling) process the package correctly; fixes a `ReferenceError: hasSharedManager is not defined` in consumer dev servers. The consuming app minifies once at its own build.

## 0.2.1

### Patch Changes

- 1439a72: Static layouts: editing can now be disabled.
  - `@dashfoo/react`: new `editable` prop (default `true`) on `DashfooLayout` and `Layout.Root` — `false` turns off every structural edit at once (tab/tabset drag, close, rename, splitter resize, external drops) while tab selection, maximize, the overflow menu, and the imperative ref API keep working. New granular flags `resizableSplits` and `draggableTabs` (both default `true`); a non-editable layout also rejects drops at the adapter level, so external-source drags under a shared `DashfooDragProvider` can't land in it. Toggleable at runtime without remounting.
  - `@dashfoo/core`: new optional global attributes `enableSplitResize` (backs splitter resizing) and `tabEnableDrag` (tree-wide default behind `tab.enableDrag`).
  - `@dashfoo/theme`: disabled splitters (`[data-separator="disabled"]`) keep their gutter size but lose the grab pill and resize cursor; a tab without a close control gets symmetric padding so the label no longer sits lopsided.

## 0.2.0

### Minor Changes

- 34feaed: Tailwind CSS v4 support via a dual artifact. New `@dashfoo/theme/tailwind.css` export: a Tailwind v4 source entry that puts the tokens in the `theme` layer and the skin in the `components` layer, and bridges the `--dashfoo-*` tokens through `@theme inline` so consumers get `dashfoo-*` utilities (`bg-dashfoo-card`, `text-dashfoo-foreground`, `rounded-dashfoo`, `font-dashfoo`, …) that follow the `data-dashfoo-theme="dark"` remap without `dark:` variants.

  The existing `@dashfoo/theme/dashfoo.css` specifier keeps working and still requires no build step — it now resolves to a prebuilt artifact compiled from the same source at package build time (unlayered, no preflight, byte-equivalent rules; the only drift is a progressive-enhancement `@supports` fallback Lightning CSS adds around the `color-mix()` dock-fill token). `@dashfoo/theme/tokens.css` is unchanged and now resolves to `src/css/tokens.css`.

### Patch Changes

- 7dcc411: Round the top corners of tab items so tabs read as attached to the tabset surface, and introduce a `--dashfoo-radius-sm` token (0.375rem) for nested chrome — tab corners, the tab focus ring, and the overflow/drag chips now resolve through it instead of a hardcoded radius.

## 0.1.0

### Minor Changes

- 7e76a84: Initial release of the default skin: framework-agnostic plain CSS over overridable `--dashfoo-*` tokens (`dashfoo.css` and `tokens.css` entry points), light by default with an opt-in dark variant via `data-dashfoo-theme="dark"`.

### Patch Changes

- 7e76a84: Replace the prop-based Panel helper with a compound `Panel.Root`, `Panel.Header`, `Panel.Title`, `Panel.Icon`, `Panel.Badge`, and `Panel.Body` API.
