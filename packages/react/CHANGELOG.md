# @dashfoo/react

## 0.13.1

### Patch Changes

- a481b17: Keep dragged tabs in the source layout when their IDs conflict with any node or float in the destination. Fix cross-window drops that fail after the pointer returns to a previously hovered tabset.
- Updated dependencies [a481b17]
  - @dashfoo/core@4.1.1

## 0.13.0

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

- 79be6bc: A `responsive` layout that mounts below its `maxWidth` now renders the compact arrangement on its first layout. It used to lay out the wide arrangement and restack it, which showed as a layout shift on phones.
- c2f044d: - A controlled layout reduces every action from the model on screen. A `dispatch` held across renders, such as the one a splitter drag commits with on release, used to reduce from the model it was created with and undo whatever changed in between.
  - A tabset lifted out of a nested row that collapsed no longer keeps the `size`, `min`, `max` and `enableResize` it had inside that row when the row ran along the other axis.
- c2f044d: The dock indicator moves to a new drop zone without a transition. It used to glide there over 60 ms, which left the highlight behind the pointer for most of a moving drag. `--dashfoo-dock-transition` now defaults to `opacity 60ms`, the idle fade.
- c2f044d: Moving or resizing a float no longer restyles everything inside it on each frame. The gesture now writes `translate`, `width` and `height` straight onto the panel and commits the geometry on release, so a move does no layout at all. A resized edge stops at the float layer's edge, and a controlled host that keeps the old geometry gets the float back where it was.
- c2f044d: A floating panel that holds a single tab no longer shows the tabset grip: the panel's title bar, the tab and the empty space in its strip already move it.
- 79be6bc: Tabs keep to one line instead of wrapping when a strip runs out of room: a long name truncates with an ellipsis and carries the full name in its `title`, the theme caps a tab at `16rem`, the overflow menu scrolls past `20rem` and truncates long entries, and the drag preview chip truncates its label. Panel titles break long unbroken strings instead of overflowing.
- c2f044d: An action now renders only what it changed. The reducer hands back every node an action left alone, so a tab, tabset or row keeps its identity until something edits it, and a component memoized on its `node` skips the rest. The layout uses this itself: selecting a tab renders that tabset and no tab panel, where it used to render every tabset and every panel twice. A vetoed close no longer takes the focus when the same tab is removed later.
- Updated dependencies [c2f044d]
- Updated dependencies [c2f044d]
- Updated dependencies [c2f044d]
  - @dashfoo/core@4.1.0

## 0.12.1

### Patch Changes

- f159044: Bump runtime dependency ranges to the current non-major line: xstate ^5.33.4, @dnd-kit/abstract and @dnd-kit/dom ^0.5.3, react-resizable-panels ^4.24.1, zustand ^5.1.0.
- Updated dependencies [f159044]
  - @dashfoo/core@4.0.1

## 0.12.0

### Minor Changes

- c4232fc: Collapsible tabsets, and button parts that render from their state.

  - `Tabset.CollapseButton` collapses a `collapsible` tabset to its strip or expands it, with `aria-expanded` and `aria-controls`. The default toolbar includes it. Dragging a splitter past the tabset's minimum also collapses it, and clicking one of its tabs expands it. `DashfooHandle` adds `collapseTabset` and `expandTabset`. Collapsed tabsets carry `data-collapsed` (`"column"`, or `"row"` side by side, where `styles.css` turns the strip vertical).
  - When a split is too small for its minimums (a layout saved on a bigger screen, or a shrinking window), its collapsible tabsets are collapsed to fit without changing the model, and expand again once there is room. They carry `data-collapsed-to-fit`, and `useTabset` reports `isCollapsedToFit`, so their expand button stays hidden.
  - `Tabset.MaximizeButton` renders nothing for the only tabset in the layout.
  - `children`, `className`, `style` and `title` on `Tabset.CloseButton`, `Tabset.Grip`, `Tabset.CollapseButton` and `Tabset.MaximizeButton` can be functions of the part's state, e.g. `{({ isCollapsed }) => (isCollapsed ? "▸" : "▾")}`.
  - `useTabset` adds `isCollapsed`, `isCollapsedToFit`, `canCollapse` and `toggleCollapsed`. The drag preview follows `global.tabSetSelectOnRemove`.

- 3507dbc: Each package's entry point lists what it exports, and what only the React layer uses moves behind `@dashfoo/core/internal`.

  Breaking in `@dashfoo/core`:

  - These are no longer exported from `@dashfoo/core`. Import them from `@dashfoo/core/internal`: `dragDockMachine`, `dropAction`, `DragState`, `DropResolution`, `resolveSnapGrid`, `decideSnap`, `settleSnap`, `snapEnabled`, `SnapGrid`, `SnapDecision`, `canCollapseTabset`, `fallbackSelectedIndex`, `warn`, `warnOnce`.

    ```diff
    - import { dragDockMachine, warn } from "@dashfoo/core";
    + import { dragDockMachine, warn } from "@dashfoo/core/internal";
    ```

  - `@dashfoo/core/internal` carries no semver promise: its exports can change in any release. A package that imports it should pin `@dashfoo/core` to an exact version, as `@dashfoo/react` does. Applications have no reason to import it.
  - Everything else `@dashfoo/core` exported is still exported under the same name.

  Breaking in `@dashfoo/react`:

  - `useTabset` no longer exposes `pendingCloseTabId`, `registerRenameInput`, `registerTablist`, `renameInputCount` and `tablistElement`. They were the store's own bookkeeping for `Tabset.Tablist` and `Tabset.RenameInput`; compose those parts instead of calling them.
  - `useLayout` no longer exposes `tablistSpace`, the registry object. Read a tabset's space with `useTabset((state) => state.tablistSpace)`, or pass your own `createTablistSpace()` to `Layout.Root`.
  - Every other export of `@dashfoo/react` keeps its name and type.

- 5f14f03: Dashboards can span windows.

  - `onTearOff` on `DashfooLayout` / `Layout.Root` is called when a tab or tabset is released outside the window, with a standalone model of that node, the release point in screen pixels and the source tabset's size. Returning `true` removes it with the new `tearOff` action. The drag preview carries `data-tear-off` while a release would tear off.
  - `dragGroup` lets layouts exchange tabs and tabsets by drag, including layouts portaled into popup windows and layouts in other browser tabs of the same origin. The receiver records the new `transferIn` action and the source `transferOut`. Tab ids must be unique within the group. Mouse drags in a grouped layout use the browser's drag and drop; `dragGroupScope: "app"` keeps a layout's drags within its copy of the app.
  - Core adds `standaloneModel(model, nodeId)` and a `foreign` option on `resolveDropIntent`, so a node from another document that shares a tabset id is not a self-drop.
  - A float's tabsets keep their grips, so dragging one out docks it anywhere. `DashfooHandle` gains `floatTabset` and `setFloatMinimized`.
  - An empty layout still takes drops: docking actions that target an empty main layout's row id seed a tabset there, and `Layout.Rows` renders a `[data-dashfoo="layout-empty"]` drop target.
  - The theme styles the tear-off chip: a dashed border and a "new window" hint.
  - Layouts rendered into another window read that window: `vh`/`vw`/`em` panel sizes, float placement, drop hit testing and the overflow menu's outside click.

- 215146f: Saved layouts, tablist space, gutters and zoom.

  - `@dashfoo/core`: new `restoreModel(value, { mapTab })` for saved layouts. It returns `null` and warns instead of throwing when the value is not a model, and `mapTab` upgrades or drops each saved tab (floats included) before the model is normalized. The selected tab stays selected when tabs before it are dropped.
  - `persist` loads through `restoreModel` and takes the same `mapTab` option, so layouts saved by an older version of an app still restore after a component is renamed or removed.
  - Each tabset measures the free space in its tablist (negative once the tabs overflow, still falling once the strip itself overflows), before paint: `useTabset((state) => state.tablistSpace)`, the `--dashfoo-tablist-space` custom property on the tablist, and `getTablistSpace` / `onTablistSpaceChange` on `DashfooHandle`. `Layout.Root` takes a `tablistSpace` from the new `createTablistSpace()` for hand-built layouts.
  - `keepMounted="activity"` keeps inactive tabs in a hidden React `<Activity>`: state survives, effects pause. Needs React 19.2; older React keeps them mounted and warns.
  - Nested rows count the splitter and any CSS `gap` between tabsets toward their minimum size, so a nested split no longer squeezes its tabsets below `tabSetMinSize`.
  - Split and float resizing follow the pointer under CSS `zoom` or a scale transform, and a new float opens inside a scaled layout instead of partly outside it (the float overlay is now always rendered, so placement uses its coordinates). Splits no longer drift by a fraction of a pixel with fractional sizes, e.g. at 150% display scaling.

- 90d4782: Richer drag and drop: whole-tabset drags from the header, edge docking, one gliding drop indicator and right-to-left support.

  - A whole tabset drags by the empty space in its header as well as its grip. The drag preview shows the extra tab count, like `Canvas (+2)`.
  - Tabsets take an `enableDrag` flag. A tabset with it off, or holding a tab with it off, can't be dragged whole.
  - Tabs and tabsets dock at the layout's edges, beside everything else, as a sidebar or bottom panel. It's on by default; turn it off with `edgeDocking={false}`. In the model, an edge dock is a `split-*` against the root row: `addNode`, `moveNode` and `moveTabset` accept `model.layout.id` as `targetId`. `resolveDropIntent` and `dropIndicator` take `edges` (a `MeasuredLayout`), and `DropIndicator.kind` gains `"edge"`.
  - The dock indicator is one element for the whole drag, rendered by the drag root, so it can slide between tabsets. Off any target it stays put with `data-idle` and fades out. Inside a float it carries `data-floating`. The default `--dashfoo-dock-transition` adds `opacity 60ms`.
  - Right-to-left layouts: the insertion index and line count from the right, left and right drops land on the screen side you dropped on, and ArrowLeft moves to the next tab. `MeasuredTabset` carries `direction`, and `measureTabset` reads it.
  - Moving the pointer within the same drop target no longer re-renders anything; only a different target updates the indicator and the drop hooks.
  - A tab or tabset turned undraggable while on screen (say `enableDrag` set to `false` after load) no longer still drags from its handle.

### Patch Changes

- 73b35ce: What the user may do with a layout, a tabset and a tab is decided in one internal module. No behaviour changes.
- 0fa9380: A collapsed tabset is sized by its own tab strip. With `tabLocation: "bottom"` and a layout nested in one of its tabs, the nested layout's strip was measured instead.
- 1323016: Pointer drags and the browser's drag and drop run through one internal drag session, and a layout registers its store instead of a copy of its model. A layout that cannot dock (`editable` or `restructurable` off) no longer hands a node over to a drop that was already in flight when it was frozen.
- 5eb191a: Removed source comments that only restated the code under them. No behaviour changes.
- 6fcd557: Row sizing computes panel shares in one internal function. No behaviour changes.
- Updated dependencies [c4232fc]
- Updated dependencies [9c47cb1]
- Updated dependencies [3507dbc]
- Updated dependencies [5f14f03]
- Updated dependencies [5eb191a]
- Updated dependencies [215146f]
- Updated dependencies [90d4782]
- Updated dependencies [1ac6f91]
  - @dashfoo/core@4.0.0

## 0.11.0

### Minor Changes

- f501d92: One options contract for every layout. `LayoutOptions` (now exported) holds the capability props, `keepMounted` and `snap`, and `Layout.Root` resolves every default in one place. `DashfooLayout` takes the same options, `restructurable` included, and passes them through.

  Breaking:

  - `useResponsiveLayout` returns `locks` instead of `maximizable` and `restructurable`. Spread it onto `Layout.Root` after your own options: `<Layout.Root {...options} {...responsive.locks} … />`.
  - `Layout.Rows` renders only the maximized tabset while one is maximized, so hand-built layouts drop their own maximize branch.
  - `useTab()` also returns `closable`, `renamable` and `draggable`, which combine the layout, tabset and tab flags. Custom tab parts should read these: `tabsClosable` and `tabsRenamable` ignore a tab's own `enableClose` and `enableRename`.
  - In `TabsetState`, `cancelRename` is now `stopEditing`, and `commitRename` is gone. Call `stopEditing`, then `renameTab`. `Tabset.RenameInput` already trims the name and skips empty or unchanged ones.

  Added:

  - Tabset roots carry `data-tabset-id`.
  - `useDropIndicator()` returns the insertion line or split zone the built-in indicator draws, so a custom indicator draws the same thing.
  - `measureTabset(id, element)` is exported. It is the measurement drops are resolved against, so a zone map built with `resolveDropIntent` matches the library.

  Fixed:

  - Without `keepMounted`, switching between two tabs that render the same component remounts it. Before, the second tab inherited the first one's component state.
  - The tab overflow menu also updates when a tab's label changes width, not only when the strip resizes.
  - The responsive hook re-renders only when the layout crosses `maxWidth`, and measures nothing without `responsive`. Before, every resize frame re-rendered the whole layout.
  - A minimized float's chip is clamped at its rendered size; it used to assume 168×34.
  - The float button caps a lifted tabset at the default float size of 480×360. It was 480×340, so the button and `floatTab` disagreed.
  - A press on the float title bar's buttons or rename input never starts a move. Tab drags already used this rule.
  - A `ref` passed to `Layout.Root` is a type error instead of being silently dropped; use `rootRef`.
  - A tab whose component is not registered warns once, whether or not `components` was passed.
  - Floats no longer render a second `[data-dashfoo="layout"]` inside their body, so rules written for the layout root stop applying to every float.
  - The dock indicator renders the rect the drop was resolved with instead of measuring the tabset again on every frame.
  - The overflow menu's icon carries `data-dashfoo="icon"` like the other built-in icons.

  Structural CSS:

  - The float is a flex column.
  - The chip's clamp reads `--dashfoo-chip-width` and `--dashfoo-chip-height`.
  - The drag preview ignores the pointer.
  - The dock indicator's z-index inside a float is set in CSS, not inline.

  `localStorageAdapter` no longer catches its own errors. The persistence loop catches and warns, as it does for any adapter.

### Patch Changes

- Updated dependencies [f501d92]
  - @dashfoo/core@3.0.0

## 0.10.0

### Minor Changes

- 86ae424: Bind internal drag subjects to their owning document and namespace draggable registrations and tab/panel accessibility IDs. Sibling and nested layouts sharing a provider reject foreign internal drops while main/float moves and external tab factories keep working. Internal `DragSubject` values now require `documentId`, and `COMMIT`/`dropAction` include the original subject for commit-time validation.

  Enforce the resolved structural permission at both drop resolution and commit, preventing external widgets and gestures started before compact mode from bypassing its docking lock. Center-only docking remains available when split docking is disabled.

- 9eec182: `Layout.Root` now mounts the drag root, so every layout gets exactly one drag manager and drag actor, shared by the main tree and its floats. Hand-built layouts with `Layout.FloatLayer` can now drag between floats and the main tree; before, each float mounted its own root and those drops failed silently. A root nested inside another (a layout under `DashfooDragProvider`, or a layout in a tab) reuses the outer one. `Layout.DragLayer` no longer mounts a root of its own: it must sit inside a `Layout.Root`, warns when it does not, and drops its undocumented `onCommit` and `splitDock` props in favour of the layout store.
- 9eec182: Remove the unused `global` prop from `Layout.FloatLayer`. Floating panels already inherit their capabilities from the layout above them; drop `global={...}` from any hand-built `<Layout.FloatLayer>`.
- 9eec182: One responsive projection. `useResponsiveLayout(model, { maxWidth, orientation? })` measures the layout's own container and returns the compact view of the model plus the lock that goes with it (`restructurable: false`, which also disables floating, and `maximizable: false`). `DashfooLayout`'s `responsive` prop runs on the same hook, so a hand-built `Layout.Root` compacts exactly like the built-in layout, keeping row ancestors so nested widget state survives the breakpoint.

  Breaking: `useResponsiveModel`, `useContainerWidth`, `matchBreakpoint`, `activeBreakpoint` and the `Breakpoint`, `ResponsiveModel` and `UseResponsiveModelOptions` types are removed from `@dashfoo/react`, and `stackModel` is removed from `@dashfoo/core`. Flattening reparented nested tabsets and remounted their content; use `useResponsiveLayout` instead.

- 9eec182: `useDashfooStore` now owns the whole document lifecycle. It takes a `persist` option (the same `string | { key, storage?, debounceMs? }` that `DashfooLayout` accepts) that loads once after hydration, restores without an undo entry or a save, debounce-saves every change and flushes on page hide and unmount. The store also returns `reset()`, which clears the saved copy and restores `defaultModel`. Hand-built layouts get the same persistence as `DashfooLayout` from the hook alone.

  Breaking: `usePersistence` and its `Persistence` and `PersistConfig` types are removed; pass `persist` to `useDashfooStore` instead. The persist input type is exported as `PersistInput`. With `persist` set, `setModel` now saves the replacement like any other change. The store no longer runs an XState actor.

### Patch Changes

- 9eec182: Drop intents and the dock indicator now come from one tab-strip measurement through `resolveDropIntent` and `dropIndicator` in `@dashfoo/core`, so the insertion index and the insertion line always mark the same slot. The index is measured against whole tab items (label plus close button), the item wrapper (`data-dashfoo="tab-item"`) carries `data-tab-id`, a layout nested in a tab no longer leaks its strip into the outer tabset's measurement, and only the layer that resolved a drop paints its indicator.
- 9eec182: `useExternalTabSource` warns once when it has no drag root above it instead of silently registering nothing.
- 9eec182: Removing a tab from a strip keeps the selection on the tab that was selected; removing a tab before it used to shift the selection onto its neighbour. Core exports the rule as `fallbackSelectedIndex`, and the tab strip's drag preview uses it instead of its own copy.
- 6d86c96: Export `warn` and `warnOnce` from `@dashfoo/core`. Both packages now report degraded paths through them, so every developer-console warning carries the same `[dashfoo]` prefix, and a missing tab component warns once per component key across layouts.
- Updated dependencies [9eec182]
- Updated dependencies [9eec182]
- Updated dependencies [86ae424]
- Updated dependencies [9eec182]
- Updated dependencies [9eec182]
- Updated dependencies [9eec182]
- Updated dependencies [9eec182]
- Updated dependencies [86ae424]
- Updated dependencies [9eec182]
- Updated dependencies [9eec182]
- Updated dependencies [6d86c96]
- Updated dependencies [9eec182]
  - @dashfoo/core@2.0.0

## 0.9.1

### Patch Changes

- 72ecd5c: Bump runtime dependency ranges to the current non-major line.
- Updated dependencies [72ecd5c]
  - @dashfoo/core@1.1.4

## 0.9.0

### Minor Changes

- c711233: Move required layout, floating-panel geometry, resize handles, and docking indicators into the exported `@dashfoo/react/styles.css` stylesheet. Import it once before an optional theme. Runtime positions use CSS custom properties, including pointer gestures and cancellation.

### Patch Changes

- 7b8d880: Handle missing array elements explicitly under `noUncheckedIndexedAccess`. Focus after selecting or closing a tab now also reaches a tab whose id is the empty string.
- 87e9b4c: Handle the tab keyboard model on `Tabset.Trigger`, the `role="tab"` button, instead of the `Tabset.Tablist` scroll viewport. Arrow keys, Home and End behave as before; to intercept them, pass `onKeyDown` to `Tabset.Trigger` and call `preventDefault()`.
- Updated dependencies [7b8d880]
  - @dashfoo/core@1.1.3

## 0.8.3

### Patch Changes

- 360e984: Bump runtime dependency ranges to the current non-major line.
- Updated dependencies [360e984]
  - @dashfoo/core@1.1.2

## 0.8.2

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

- Updated dependencies [f22592b]
  - @dashfoo/core@1.1.1

## 0.8.1

### Patch Changes

- f63fe7f: Make responsive subscription ownership explicit and separate layout capability resolution from rendering while preserving interaction behavior.

## 0.8.0

### Minor Changes

- 33a9856: Close the "model reaches a state no reader expects" class of bugs, and collapse
  the representations that let them in.

  **Fixes**

  - `moveNode` and the `moveTabset` split path detached the node before checking
    that the destination resolved. An unresolvable `targetId` destroyed the tab or
    the whole tabset; `normalize` could not bring it back. Both branches now
    resolve the target first, matching what the `moveTabset` center path already
    did.
  - `normalize` reconciled `maximizedTabsetId` against every tabset including
    those inside floats. `dispatch({ type: "floatTabset", tabsetId })` on the
    maximized tabset therefore rendered it twice, once as the main area's
    maximized view and once inside the float. It is now checked against the main
    layout only, so floating a maximized tabset clears maximize.
  - An action that changed nothing still allocated a new model, so it spent an
    undo slot **and** cleared the redo stack. Clicking the already-selected tab
    dispatches `selectTab`, so this was ordinary traffic. `reducer` now returns its
    input by reference when nothing changed, and `history.dispatch` records
    nothing. This is not coalescing (ADR 0002): two distinct edits are still two
    entries.
  - In controlled mode the XState machine ran alongside the `model` prop and kept
    its own copy. A host that vetoed or ignored an `onModelChange` left the machine
    holding a document the prop did not describe, and the next dispatch was
    computed from that shadow copy. The mode is now latched at mount and only one
    source is ever read.
  - Compact mode stripped `maximizedTabsetId` via `stackModel` but still published
    `maximizable: true`, so the Maximize button was live, did nothing visible, and
    then applied itself when the container widened.
  - `Tabset`'s post-close focus restore was an unanchored boolean. A vetoed
    `deleteTab` left it set, and the next unrelated dispatch stole focus.
  - `snapEnabled` approximated the snap grid from the raw config without seeing
    the panel count, so `{ step: 100 }` (and `{ divisions: "panels" }` on a
    one-panel row) reported snapping on for a row with no reachable target and
    armed the per-move snap path.

  **Breaking**

  - Tree helpers are model-scoped: `findRow(model, id)` and
    `findTabsetParent(model, tabsetId)` no longer take a `RowNode` root. Matching
    is predicate-first, so an id shared by nodes of different kinds can no longer
    make two helpers disagree.
  - `resolveDockTarget` returns a `DockLocation` instead of a `DockTarget`.
    `DockTarget` and `dockLocationFor` are gone.
  - The snap functions take a resolved `SnapGrid` (new `resolveSnapGrid`) rather
    than a `SnapConfig`, and `snapEnabled(grid)` is a check on that grid.
  - `moveTabset` actions no longer carry `index`; the reducer never read it.
  - `dragDockMachine`'s context is one `DragState` union, `OVER` carries
    `{ drop: DropResolution | null }`, and `COMMIT` echoes the resolving `scope`.
    New: `dropAction`, `DragState`, `DropResolution`. The machines barrel exports
    named symbols instead of `export *`, so `DashfooContext`, `DashfooEvent`,
    `DashfooMachineInput`, `DragContext`, `DragEmitted` and `DragEvent` are no
    longer public (`DragContext` collided with the React context of the same name
    in `@dashfoo/react`).
  - `DashfooLayoutProps` is a discriminated union: `model` XOR
    `defaultModel`, and `persist` only alongside `defaultModel`. The combinations
    that used to type-check and silently do nothing no longer compile.
    `DashfooLayoutCommonProps` is exported for helpers that spread overrides.
  - The controlled `model` prop is normalized before render, and `setModel` /
    `resetLayout` warn once instead of silently doing nothing.
  - `TabsetState.restoreFocus` is now `pendingCloseTabId: string | null`.

  **Internals**

  - `normalize` prunes in one pass that reports the tabsets it kept, instead of
    walking every root three times with two restatements of the pruning rule.
  - `RowNode` is one self-referential zod schema (zod 4 getter recursion) instead
    of three hand-maintained declarations of the same shape.
  - `placeBesideTarget` no longer accepts the `center` it cannot implement, and
    drives split geometry from an exhaustiveness-checked table rather than
    geometry's nullable `splitEdge`.
  - Resolving a drop makes one DOM pass over the target tab strip instead of
    three, and `dragmove`/`collision` coalesce into one resolve per frame.
  - An overflowing tab strip no longer re-renders its tabset on every scroll frame.
  - The persisted layout is read and parsed once on mount, not twice with two
    different answers for an unreadable value.
  - Toolbar visibility is one `useTabsetChrome()` record, so the layout and the
    controls cannot disagree (they did: only the float button knew about
    `hasFloatLayer`, so a floatable tabset without a `Layout.FloatLayer` drew an
    empty toolbar).
  - Tab arrow-keys step from the visual selection, which is where focus actually
    sits during a drag.

### Patch Changes

- Updated dependencies [33a9856]
  - @dashfoo/core@1.1.0

## 0.7.1

### Patch Changes

- 8cbbcae: Raise the zustand dependency floor to 5.0.15.

## 0.7.0

### Minor Changes

- 3476369: `Layout.Root` takes a `restructurable` prop. When it is `false` the tree is frozen (no tab or tabset dragging, no splitter resizing, no floating) while tabs stay closable and renamable, which is what compact responsive mode needs. `DashfooLayout` uses it instead of overriding four capability props one by one, and it no longer discards an explicitly dispatched `adjustSplit` while compact. `Layout.FloatLayer`'s `global` prop is now optional and unused: floating panels inherit their capabilities from the layout above them.

### Patch Changes

- 3476369: Add `dockLocationFor(target)` and `splitEdge(location)` to the geometry module, so the structured `DockTarget` is flattened to a `DockLocation` in one place and parsed back in one place instead of being assembled with string concatenation and taken apart with `startsWith`. The serialized `DockLocation` values are unchanged.

  `zoneRect` is now exhaustive over `DockLocation` rather than falling back to the input rect: a caller passing a location outside the enum, which TypeScript already rejects, now gets an error instead of a silent identity result.

- 77f8e4a: Collapse the snap-resize state in `RowView` into one discriminated state machine and move the snap policy into `@dashfoo/core`.

  `RowView` tracked a resize gesture across six refs plus a `useState`, one of which existed only to shadow the other. Two callbacks recomputed the snap decision independently with different guard combinations, and combinations like "syncing and snapping at the same time" were representable. The gesture now lives in a single `use-snap-resize` hook holding one `ResizeState` (`idle`, `syncing`, `dragging`, `snapped`); the highlighted boundary is derived from that state rather than stored beside it, and `data-dashfoo-snapping` is rendered as a prop instead of written straight onto the DOM node.

  `@dashfoo/core` gains `decideSnap(sizes, boundaryIndex, config)` and `settleSnap(sizes, boundaryIndex, config)`, which answer "does snapping apply here, and where does the boundary land" next to `snapSizes` and `resolveSnapTargets`. Both are additive; no existing export changed.

- bf17fd3: Move the model invariants to the parse boundary: `weight` and `floats` are now always present on a parsed model, and `selected` is clamped where it is written.

  `dashfooSchema` still accepts everything it accepted before. What changes is the shape it hands back:

  - `floats` defaults to `[]`, so `Dashfoo.floats` is `FloatNode[]` rather than `FloatNode[] | undefined`. `normalize` no longer maps an emptied list back to `undefined`.
  - `weight` defaults to `1` on rows and tabsets, so `RowNode.weight` and `TabsetNode.weight` are `number`.
  - `tabsetNodeSchema` gained a transform that clamps `selected` into `[0, children.length - 1]`. It is a `ZodPipe` now, not a `ZodObject`, so `.pick()`/`.extend()` on it no longer compile. `tabsetNodeObjectSchema` is exported for that: the same object, before the transform.

  If you construct models with the builders (`model`, `row`, `tabset`) nothing changes: they fill the same defaults, and `tabset()` now clamps the `selected` you pass it.

  If you hold hand-written model literals typed as `Dashfoo`, they will stop compiling, because `weight` and `floats` are required in that type. Two ways out:

  ```ts
  // 1. Parse it. Also gets you validation and the clamps.
  import { parseModel } from "@dashfoo/core";
  import type { DashfooInput } from "@dashfoo/core";

  const stored: DashfooInput = { version: 1, global: {}, layout: { /* no weight needed */ } };
  const model = parseModel(stored);

  // 2. Keep the literal and add what the type now asks for.
  const model: Dashfoo = { version: 1, global: {}, floats: [], layout: { …, weight: 1 } };
  ```

  `DashfooInput` (`z.input<typeof dashfooSchema>`) is the loose input shape, exported so host-supplied or stored data has a type that does not demand the filled-in fields.

  `weight`'s default is `1`, the value every reader already used for a missing weight (`row-view` summed `child.weight ?? 1`). `placeBesideTarget` was the one place that read a missing weight as `100`, which is why docking beside an unweighted target used to halve it to `50` and collapse its unweighted siblings to a sliver of the row. Nothing renders differently: a row whose children all omitted `weight` already split evenly, and every explicit weight is untouched.

  `normalize` keeps the structural work (dropping empty tabsets and rows, collapsing single-child rows, healing `activeTabsetId`/`maximizedTabsetId`) and no longer re-walks the tree clamping `selected`. The actions that can push `selected` out of range clamp the tabset they touch instead: `selectTab`, `deleteTab`, `moveNode`, `floatTab`, `dockFloat`, and a `selected` written through `updateNodeAttributes`. The one behaviour this drops: a hand-written model with an out-of-range `selected`, passed straight to `model`/`defaultModel` without being parsed, is no longer silently repaired at mount.

  Serialized output grows the filled-in fields, so `toJSON` now emits `"floats":[]` and a `"weight"` on every row and tabset. Stored payloads written by an older version still load: the schema fills in what they omit.

  `DashfooMachineInput` is the new name for the XState input type previously exported as `DashfooInput` (`{ model: Dashfoo }`).

  On the React side only fallbacks went away (`store.model.floats ?? []`, four `child.weight ?? 1` reads in `row-view`); no prop or hook signature changed.

- 3476369: `undo()` and `redo()` now warn once when the layout is controlled through the `model` prop, instead of returning in silence. `canUndo()` and `canRedo()` keep reporting `false` in that mode.

  `dispatch` now runs through the same internal actor whether or not the layout is controlled. In controlled mode it therefore derives the next model from the actor's present document, which every new `model` prop syncs into, rather than from the prop directly. A consumer that feeds `onModelChange` back into `model` sees no difference; one that ignores `onModelChange` now sees successive dispatches compound instead of each starting from the unchanged prop.

- 9442365: One drag actor per tree instead of one per layer.

  `DragProvider` (`Layout.DragLayer`) used to start its own `dragDockMachine` and attach its own listener set to the shared manager, and `FloatPanel` mounts one per float. With M floats open, a single pointer move fanned out to M+1 actors: M of them did not own the target, resolved `intent: null`, and would have swallowed the drop through the machine's `hasValidDrop` guard. Because N actors cannot be read as one value, drag state was mirrored into a module-level zustand store with hand-written equality and an ownership token to decide which actor's write won.

  The actor, the manager and the listener set now live in `DashfooDragProvider`. A layer registers a scope (`{ layerId, resolveIntent, commit }`) and nothing else; the shared listener looks up the layer that owns the drop target, asks it for an intent, and routes the committed action back to that same layer. `createDragSubjectStore`, `DragSubjectStoreContext`, the null store, `sameDragSubject`, the ownership token and the 20-line mirror effect are gone.

  `useDragSubject` and `useDropIntent` keep their signatures and their behaviour, including returning `null` outside a provider rather than throwing, since a component that renders both inside and outside a layout should not crash in one of them. They read the provider's actor through `useSelector`, with the same value-equality gate the mirror store applied, so a pointer move that resolves to the same slot still does not re-render their consumers.

  A `Layout.DragLayer` with no `DashfooDragProvider` above it now mounts one internally (it used to create a bare manager), so hand-composed layouts keep working and also get the drag-preview overlay wiring they already had.

- Updated dependencies [3476369]
- Updated dependencies [77f8e4a]
- Updated dependencies [3476369]
- Updated dependencies [bf17fd3]
  - @dashfoo/core@1.0.0

## 0.6.4

### Patch Changes

- Updated dependencies [469da4c]
- Updated dependencies [863fcdf]
  - @dashfoo/core@0.5.2

## 0.6.3

### Patch Changes

- af26f5a: Keep responsive dispatch behavior tied to the committed React render.

## 0.6.2

### Patch Changes

- adbaa4b: Bump react-resizable-panels to ^4.12.1

## 0.6.1

### Patch Changes

- bc8a2a5: Stabilize hook identities and fix a key/spread ordering hazard. `useTabDraggable`, `useTabsetDraggable`, `useTabsetDroppable`, and `useResponsiveModel` now return referentially stable objects across re-renders, so consumers can hold the whole result in hook deps without their memoization dissolving. `Tabset.Content` now places the per-tab `key` after the props spread in keepMounted mode, so a spread value can never overwrite React's tab identity.
- 7a22ce3: Update the @xstate/react dependency to v6. No API surface changes — the hooks dashfoo uses (useActorRef, useSelector) are unchanged, and v6 stays peer-compatible with xstate ^5.28 and React 18/19.

## 0.6.0

### Minor Changes

- 5fbe904: Tabsets now register as real dnd-kit `Droppable`s with a custom occlusion-aware collision detector (topmost `elementFromPoint` wins), replacing the hand-rolled tabset registry and per-move hit-test scan. The drop target is resolved by dnd-kit's collision pass, globally across every layer sharing one manager; each drag layer claims only its own targets, so cross-layer drops commit exactly once. Behavior is unchanged: floats still occlude docked tabsets, `editable`/self-drop gates still apply at drag time.
- 5fbe904: Drag-preview chip now rides dnd-kit's Feedback plugin (overlay mode) instead of hand-rolled positioning. The chip element is handed to Feedback's `overlay` accessor at mount, so the source tab is never promoted or placeholder-cloned, per-move positioning happens outside React, and cross-layout drags under one `DashfooDragProvider` show a single chip instead of one per layer. Aborted external drags (invalid `createTab`) now cancel the underlying dnd-kit operation. Drop animation is off — drops settle immediately. The `data-dashfoo="drag-preview"` theme contract is unchanged.

## 0.5.2

### Patch Changes

- 60c6110: Enlarge floating-panel resize hit areas. Edge bands are now 12px (was 6px) and
  straddle the frame border evenly, and corners are 20px (was 14px), so the
  side and bottom edges are far easier to grab with the mouse.

  Fix a resize/move gesture that could lose its pointer on a fast drag and keep
  following the cursor without the button held. A resize now captures the pointer
  up front (so a fast drag never leaks events to the layout beneath), a move with
  no button down ends the gesture, and an OS-cancelled drag reverts instead of
  committing a half-finished rect.

  Fix the drop indicator painting on top of floating panels: a drop aimed at a
  docked tabset now renders behind the float layer (only a float's own indicator
  sits above it).

  Add `title` tooltips to the icon-only chrome buttons (float minimize / dock-back,
  tabset move / maximize / float, tab close, and the tab-overflow menu) so hovering
  reveals what each icon does.

## 0.5.1

### Patch Changes

- aaeaf21: Ship unminified ESM so downstream bundlers (Vite/esbuild dep pre-bundling) process the package correctly; fixes a `ReferenceError: hasSharedManager is not defined` in consumer dev servers. The consuming app minifies once at its own build.
- Updated dependencies [aaeaf21]
  - @dashfoo/core@0.5.1

## 0.5.0

### Minor Changes

- 6ab3d24: Floating panels. A panel can float out of the docked layout into a draggable, resizable overlay and dock back, FlexLayout style — in-app, not a separate window.

  **Core.** Floats are first-class model nodes: `Dashfoo` gains an optional `floats: FloatNode[]`, each owning its own `RowNode` layout subtree, an in-app `geometry`, its own unique `name` ("Panel", "Panel 1", …, assigned when floated; renames are deduped), and an optional `minimized` flag, so floated panels serialize and self-heal like docked ones. New actions — `floatTab`, `floatTabset`, `dockFloat`, `moveFloat`, `setFloatMinimized`, `renameFloat` — plus a `floatNode` builder and tree helpers (`collectRoots`, `findFloat`, `findRootContaining`). Every existing action and `normalize` span all roots (main layout + floats), so a tab can move between a float and the main layout; `normalize` drops a float once its last panel leaves; `dockFloat` restores a float as its own panel (all tabs grouped) by default; and `stackModel` flattens only the main layout (floats pass through, so the compact view never duplicates a floated panel).

  **React.** `DashfooLayout` gains a `floatable` prop that adds a per-tabset float control and renders floating panels; the imperative handle gains `floatTab(tabId)` / `dockFloat(floatId)`. Each float renders in the SAME React tree (no window, no portal) and shares one drag manager with the docked layout, so app context, events, styling, and **dragging tabs into and out of a float** all just work. The viewport-fixed overlay lets a float be dragged anywhere on the page; edge/corner handles resize it (one `moveFloat` per gesture); the window title shows the float's own name and is double-click renamable (`renameFloat`); a minimize control collapses it to a draggable chip (`setFloatMinimized`); and "Dock back" returns it as its own panel. Clicking anywhere in a float raises it above the others, and floats honor the `editable` umbrella — under `editable={false}` a float is static (selectable content and raise-to-front, but no move, resize, rename, minimize, or dock-back). New `Layout.FloatLayer` and `Tabset.FloatButton` for hand-built layouts — `Tabset.FloatButton` hides and warns when no `Layout.FloatLayer` is present.

  **Theme.** Floating-panel chrome for `[data-dashfoo="float"]` — an elevated window frame, a draggable title bar with grip + title, minimize and dock-back controls, resize handles, and the minimized chip — with the float button matching the maximize control.

### Patch Changes

- Updated dependencies [6ab3d24]
  - @dashfoo/core@0.5.0

## 0.4.0

### Minor Changes

- bd4dbda: Configurable magnetic snap points for split resize. Set `snap` on `DashfooLayout` (or `global.snap` in the model, or per-row via a `RowNode`'s `snap`) and the dragged boundary pulls onto a grid while the pointer is within `threshold` percent (default `4`), sticking until it leaves the threshold and committing as a single undo step on release. The grid is the union of `step` (multiples of a fixed percent) and `divisions` (even splits — multiples of `100/d`, where `d` is the number, or `"panels"` to divide by the row's panel count, so a 3-panel row snaps to thirds and a 4-panel row to quarters). The panels glide smoothly onto the snap line (`--dashfoo-snap-transition`, scoped to the snapping group so free-drag tracking stays 1:1 with the pointer) and the active splitter highlights (`data-dashfoo-snapped`, themed by `--dashfoo-snap`) while a snap is engaged — both honor `prefers-reduced-motion`. `{ step: 0 }` on a row opts it out of an inherited default; snapping is locked off in compact mode.

  The engine adds the pure `snapSizes` / `resolveSnapTargets` / `snapEnabled` helpers and a `SnapConfig` (`snapSchema`) on `globalAttributesSchema` and `rowNodeSchema`; built on rrp's continuous `onLayoutChange` + `setLayout`, with `onLayoutChanged` committing the snapped weights.

- 6516f6c: Responsive lock-on-mobile. `DashfooLayout` gains a `responsive={{ maxWidth, orientation? }}` prop: at or below `maxWidth` (measured on the layout's own container) it renders a stacked column and locks tab/tabset drag and split resize, leaving tap-to-switch and maximize. The stacked view is a derived projection of the model — the canonical model is never mutated, so the layout is never remounted and widening back restores the desktop arrangement exactly (undo history, persistence, selection, and mounted panels all survive the breakpoint cross).

  A new `useContainerWidth()` hook (`[ref, width]` via `ResizeObserver`) exposes the same building block for hand-built `Layout.*` layouts, and `Layout.Root` now accepts a `rootRef` to measure its root element.

  Breaking: `useResponsiveModel` no longer returns `defaultModel`/`key` (the old remount-based contract). It now returns `{ breakpoint, containerRef, model, isCompact, draggableTabs, draggableTabsets, resizableSplits }` and `Breakpoint` gains an optional `compact` flag — feed the model and lock flags as reactive props (no `key`, no remount). The pre-existing `key`-remount pattern destroyed store, history, and tab state on every breakpoint cross; this replaces it.

### Patch Changes

- 87206a1: Bump the bundled `@dnd-kit/dom` from `0.4.0` to `^0.5.0`. No API or drag-behavior changes — the drag adapter and the full Playwright drag/dock e2e suite pass unchanged.
- bb86e9a: Fix "Maximum update depth exceeded" crash when a tab move adds or removes a panel.

  The resize `Group` was keyed on the concatenation of its children's ids, so it
  remounted whenever a row's child set changed (e.g. dragging a tab out of a
  tabset, collapsing it). react-resizable-panels force-updates inside its own
  unmount cleanup, and remounting the Group during that commit looped. The Group
  is now keyed on the stable row id and reconciles its panels in place. The
  imperative layout sync also now skips when the panel set changed (the panels'
  `defaultSize` already encodes the weights), avoiding an "Invalid N panel layout"
  error that the in-place reconciliation otherwise surfaced.

- Updated dependencies [c42802b]
- Updated dependencies [bd4dbda]
  - @dashfoo/core@0.4.0

## 0.3.0

### Minor Changes

- 301dcce: The tab-strip drop indicator is a thin insertion line again instead of a tab-shaped ghost, keeping the dock pane's fill and border styling (`--dashfoo-dock-fill` / `--dashfoo-dock-border`). The line is 4px wide, spans the strip height, centers on the slot boundary, and is clamped inside the strip. `--dashfoo-dock-tab-radius` is gone; the new `--dashfoo-dock-line-radius` (default `2px`) rounds the line's ends.
- 1439a72: Static layouts: editing can now be disabled.

  - `@dashfoo/react`: new `editable` prop (default `true`) on `DashfooLayout` and `Layout.Root` — `false` turns off every structural edit at once (tab/tabset drag, close, rename, splitter resize, external drops) while tab selection, maximize, the overflow menu, and the imperative ref API keep working. New granular flags `resizableSplits` and `draggableTabs` (both default `true`); a non-editable layout also rejects drops at the adapter level, so external-source drags under a shared `DashfooDragProvider` can't land in it. Toggleable at runtime without remounting.
  - `@dashfoo/core`: new optional global attributes `enableSplitResize` (backs splitter resizing) and `tabEnableDrag` (tree-wide default behind `tab.enableDrag`).
  - `@dashfoo/theme`: disabled splitters (`[data-separator="disabled"]`) keep their gutter size but lose the grab pill and resize cursor; a tab without a close control gets symmetric padding so the label no longer sits lopsided.

- 301dcce: Add `useDropIntent()`: the live drop intent (`{ targetId, location, index? }` — where the drag would land if dropped right now), or `null` when nothing is dragging or the pointer is over no valid target. `DashfooDragProvider` now also hosts the drag store, so `useDragSubject` and `useDropIntent` work anywhere under the provider (widget lists, custom drop indicators), not just inside the layout.

### Patch Changes

- Updated dependencies [301dcce]
- Updated dependencies [1439a72]
  - @dashfoo/core@0.3.0

## 0.2.0

### Minor Changes

- c0eec7a: The tab-strip drop indicator is now a ghost shaped exactly like the tab it previews instead of a thin insertion line: it takes the dragged tab-item's width, sits in the same vertical box as the target strip's tabs, and shares the split-zone pane's fill and border vars. Its corners read the new `--dashfoo-dock-tab-radius` variable (the shipped theme rounds only the top corners, like its tabs). The indicator now morphs between the ghost and the pane instead of remounting. The `--dashfoo-dock-line` and `--dashfoo-dock-line-radius` CSS variables are gone.
- 7dcc411: External drag sources: drag new tabs into a layout from outside it (a widget list, a palette). `@dashfoo/react` adds `DashfooDragProvider` — sharing one drag manager between a layout and outside sources — and `useExternalTabSource({ createTab, label, disabled })`, which registers any element as a drag source. `@dashfoo/core`'s `dragDockMachine` gains an `external` drag subject that commits the existing `addNode` action on drop, carrying the `TabNode` returned by `createTab` (validated against the tab schema at drag start).
- 70bdb84: Export the full layout as compound primitives. Two new namespaces, same pattern
  as `Panel`: `Layout` (`Root`, `DragLayer`, `Rows` with a `renderTabset` render
  prop, and `Tabset` — the stock composition) and `Tabset` (`Root`, `TabStrip`,
  `Tablist`, `Tab`, `Trigger`, `RenameInput`, `CloseButton`, `Content`,
  `Toolbar`, `OverflowMenu`, `Grip`, `MaximizeButton`). `DashfooLayout` is now a
  thin assembly of these same parts, so a hand-built layout loses nothing —
  selection, close-with-focus-restore, inline rename, keyboard navigation,
  overflow, maximize, and drag-dock all live in the parts.

  Part coordination runs on scoped zustand stores with selector hooks:
  `useLayout(selector)`, `useTabset(selector)`, `useTab()`, and a public
  `useDragSubject()`. Breaking: `DashfooContext`, `useDashfooContext`, and
  `DashfooContextValue` are gone — select from `useLayout` instead. zustand joins
  the bundled dependencies.

  Also fixes drag activation for custom tab labels: the pointer sensor's default
  guard vetoed any pointerdown landing on an element inside the trigger button
  (plain-text labels dodged it; element labels silently lost dragging). The
  sensor is now configured to treat the draggable itself as the handle while
  still refusing genuinely interactive children.

### Patch Changes

- 7dcc411: An external drag source whose `createTab` throws now warns and aborts that drag instead of breaking the drag interaction.
- 7dcc411: Flush pending layout saves on `pagehide` and `visibilitychange` → hidden. A reload or tab close never unmounts React, so a change made inside the debounce window (default 300 ms) used to die with the page — reloading right after a drag silently lost it.
- Updated dependencies [7dcc411]
- Updated dependencies [7dcc411]
- Updated dependencies [7dcc411]
  - @dashfoo/core@0.2.0

## 0.1.0

### Minor Changes

- 7e76a84: Replace the prop-based Panel helper with a compound `Panel.Root`, `Panel.Header`, `Panel.Title`, `Panel.Icon`, `Panel.Badge`, and `Panel.Body` API.
- 7e76a84: Add model and React support for row/tabset min and max sizes, plus a default tabset minimum size.

### Patch Changes

- 7e76a84: dock indicator inline fallbacks now use neutral oklch values
- Updated dependencies [7e76a84]
- Updated dependencies [7e76a84]
  - @dashfoo/core@0.1.0
