# @dashfoo/core

## 4.1.1

### Patch Changes

- a481b17: Keep dragged tabs in the source layout when their IDs conflict with any node or float in the destination. Fix cross-window drops that fail after the pointer returns to a previously hovered tabset.

## 4.1.0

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

- c2f044d: - A controlled layout reduces every action from the model on screen. A `dispatch` held across renders, such as the one a splitter drag commits with on release, used to reduce from the model it was created with and undo whatever changed in between.
  - A tabset lifted out of a nested row that collapsed no longer keeps the `size`, `min`, `max` and `enableResize` it had inside that row when the row ran along the other axis.
- c2f044d: An action now renders only what it changed. The reducer hands back every node an action left alone, so a tab, tabset or row keeps its identity until something edits it, and a component memoized on its `node` skips the rest. The layout uses this itself: selecting a tab renders that tabset and no tab panel, where it used to render every tabset and every panel twice. A vetoed close no longer takes the focus when the same tab is removed later.

## 4.0.1

### Patch Changes

- f159044: Bump runtime dependency ranges to the current non-major line: xstate ^5.33.4, @dnd-kit/abstract and @dnd-kit/dom ^0.5.3, react-resizable-panels ^4.24.1, zustand ^5.1.0.

## 4.0.0

### Major Changes

- c4232fc: Collapsible tabsets and a choice of which tab takes over when the selected one leaves.

  - Tabsets take `collapsible` and `collapsed`. The new `setTabsetCollapsed` action (`{ tabsetId, collapsed }`) collapses a collapsible tabset to its strip or expands it, and its `weight` stays the share it expands back to. Selecting a tab expands its tabset. A row always keeps one expanded child: the action won't collapse the last one, `normalize` expands a row left with only collapsed children, and `canCollapseTabset(parent, tabset)` answers the same question for renderers. `collapsible` is a mutable tabset attribute, and the builders take both flags.
  - `global.tabSetSelectOnRemove` picks the heir when the selected tab is closed or dragged out: `"neighbor"` (default, as before) or `"recent"`, the tab selected before it. Under `"recent"`, `normalize` keeps each tabset's `selectionHistory` (tab ids, most recent first) in the model.

  Breaking: `fallbackSelectedIndex(count, removedIndex)` is now `fallbackSelectedIndex(tabset, removedIndex, policy?)`.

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

### Minor Changes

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

- 9c47cb1: A drop into an empty layout creates its first tabset when it lands. Docking used to seed one while looking the target up and rely on `normalize` to remove it when the drop failed. No behaviour changes.
- 5eb191a: Removed source comments that only restated the code under them. No behaviour changes.
- 1ac6f91: Require zod ^4.6.7. Earlier 4.x releases can exhaust memory while validating oversized constrained collections (GHSA-mrhx-c7xc-m3w5).

## 3.0.0

### Major Changes

- f501d92: Docking lives in one place. The zone geometry, drop intents and drag machine sit together in `dock/`, and the dock location enum joins the model, so imports run one way: model, then state, then dock. `DragSubject` and `DropIntent` belong to the drop-intent module instead of the drag machine and the actions. Public names are unchanged except:

  - `splitEdge`, `BandOptions`, `edgeSchema` and `Edge` are removed. `resolveDockTarget(pointer, rect)` and `dockZonePolygons(rect)` always use the 22% band, so a painted zone map can't disagree with live drops.
  - `collectTabsetsInRow(row)` returns the tabsets instead of filling an array you pass in.
  - `findTabsetParent` also returns the `tabset` it found.
  - New `DEFAULT_FLOAT_NAME` (`"Panel"`) and `DEFAULT_FLOAT_GEOMETRY`. Docking names new floats from the first, and `@dashfoo/react` reads both, so the default title and size each have one definition.
  - `fromJSON` validates the parsed JSON once, through `dashfooSchema`.
  - `DropResolution` carries the `indicator` (from `dropIndicator`) next to the `intent`, so whoever resolves a drop measures the tabset once and the indicator renders that result.

  Fixed:

  - `moveNode` that splits a one-tab tabset off its own tab is a no-op. Before, a direct dispatch moved the tab into a new tabset at half the weight and spent an undo step.
  - `setMaximizedTabset` with a tabset that lives in a float is a no-op. Before, it cleared the current maximize.
  - `dockFloat` with a `targetId` that is not in the main layout is a no-op. Before, it silently docked next to the active tabset.

## 2.0.0

### Major Changes

- 9eec182: Give the history functions explicit names: `dispatch` is now `dispatchToHistory`, `undo` is `undoHistory`, `redo` is `redoHistory`, `canUndo` is `canUndoHistory` and `canRedo` is `canRedoHistory`. `createHistory` now normalizes the model it receives, so every history holds a canonical document.
- 9eec182: `normalize` clamps every tabset's `selected` into its strip. `tabsetNodeSchema` now checks shape only, so `tabsetNodeSchema.parse` and `dashfooSchema.parse` keep an out-of-range `selected` for `normalize` (and `parseModel`) to clamp. `tabsetNodeObjectSchema` is removed: `tabsetNodeSchema` has no transform left to bypass.
- 9eec182: Remove `dashfooMachine`. It had one state and mapped each event onto a history function, so it added indirection without a lifecycle. Hold a `History` from `createHistory` and step it with `dispatchToHistory`, `undoHistory` and `redoHistory`. `dragDockMachine` is unchanged.
- 9eec182: One responsive projection. `useResponsiveLayout(model, { maxWidth, orientation? })` measures the layout's own container and returns the compact view of the model plus the lock that goes with it (`restructurable: false`, which also disables floating, and `maximizable: false`). `DashfooLayout`'s `responsive` prop runs on the same hook, so a hand-built `Layout.Root` compacts exactly like the built-in layout, keeping row ancestors so nested widget state survives the breakpoint.

  Breaking: `useResponsiveModel`, `useContainerWidth`, `matchBreakpoint`, `activeBreakpoint` and the `Breakpoint`, `ResponsiveModel` and `UseResponsiveModelOptions` types are removed from `@dashfoo/react`, and `stackModel` is removed from `@dashfoo/core`. Flattening reparented nested tabsets and remounted their content; use `useResponsiveLayout` instead.

- 9eec182: Remove exports nothing consumed: `findRootContaining`, the `TabContainer` alias (`TabLocation.container` is a `TabsetNode`), and the snap internals `snapSizes`, `resolveSnapTargets`, `DEFAULT_SNAP_THRESHOLD` and `SnapResult`. Snap through `resolveSnapGrid`, `decideSnap` and `settleSnap`.

### Minor Changes

- 9eec182: Add `resolveDropIntent` and `dropIndicator`: pure drop-intent resolution over a measured tabset. They decide self-drops from the drag subject, strip versus body, the insertion index and the `splitDock` override, and derive the insertion line or split zone from the same measurement.
- 86ae424: Bind internal drag subjects to their owning document and namespace draggable registrations and tab/panel accessibility IDs. Sibling and nested layouts sharing a provider reject foreign internal drops while main/float moves and external tab factories keep working. Internal `DragSubject` values now require `documentId`, and `COMMIT`/`dropAction` include the original subject for commit-time validation.

  Enforce the resolved structural permission at both drop resolution and commit, preventing external widgets and gestures started before compact mode from bypassing its docking lock. Center-only docking remains available when split docking is disabled.

- 9eec182: Removing a tab from a strip keeps the selection on the tab that was selected; removing a tab before it used to shift the selection onto its neighbour. Core exports the rule as `fallbackSelectedIndex`, and the tab strip's drag preview uses it instead of its own copy.
- 6d86c96: Export `warn` and `warnOnce` from `@dashfoo/core`. Both packages now report degraded paths through them, so every developer-console warning carries the same `[dashfoo]` prefix, and a missing tab component warns once per component key across layouts.

### Patch Changes

- 9eec182: Every docking action now activates the tabset that received the moved content. `moveNode`, `moveTabset` and `addNode` onto a tabset's center used to leave focus where it was, so merging the active tabset away dropped focus to the first tabset. `addNode` with a tab id already in the layout is ignored with a `[dashfoo]` warning instead of creating a duplicate.
- 9eec182: The reducer detects a no-op once, by comparing the normalized result with its input, and returns the input object when they match. Maximizing a float's tabset or an unknown id, and re-sending an identical `min`, `max`, `snap` or `config`, no longer record an undo step or clear the redo stack.
- 86ae424: Reject occupied caller-supplied float IDs before detaching tabs or tabsets, leaving the document and undo history unchanged.

## 1.1.4

### Patch Changes

- 72ecd5c: Bump runtime dependency ranges to the current non-major line.

## 1.1.3

### Patch Changes

- 7b8d880: Handle missing array elements explicitly under `noUncheckedIndexedAccess`. Focus after selecting or closing a tab now also reaches a tab whose id is the empty string.

## 1.1.2

### Patch Changes

- 360e984: Bump runtime dependency ranges to the current non-major line.

## 1.1.1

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

## 1.1.0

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

## 1.0.0

### Major Changes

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

### Minor Changes

- 3476369: Add `dockLocationFor(target)` and `splitEdge(location)` to the geometry module, so the structured `DockTarget` is flattened to a `DockLocation` in one place and parsed back in one place instead of being assembled with string concatenation and taken apart with `startsWith`. The serialized `DockLocation` values are unchanged.

  `zoneRect` is now exhaustive over `DockLocation` rather than falling back to the input rect: a caller passing a location outside the enum, which TypeScript already rejects, now gets an error instead of a silent identity result.

### Patch Changes

- 77f8e4a: Collapse the snap-resize state in `RowView` into one discriminated state machine and move the snap policy into `@dashfoo/core`.

  `RowView` tracked a resize gesture across six refs plus a `useState`, one of which existed only to shadow the other. Two callbacks recomputed the snap decision independently with different guard combinations, and combinations like "syncing and snapping at the same time" were representable. The gesture now lives in a single `use-snap-resize` hook holding one `ResizeState` (`idle`, `syncing`, `dragging`, `snapped`); the highlighted boundary is derived from that state rather than stored beside it, and `data-dashfoo-snapping` is rendered as a prop instead of written straight onto the DOM node.

  `@dashfoo/core` gains `decideSnap(sizes, boundaryIndex, config)` and `settleSnap(sizes, boundaryIndex, config)`, which answer "does snapping apply here, and where does the boundary land" next to `snapSizes` and `resolveSnapTargets`. Both are additive; no existing export changed.

- 3476369: Fix `updateNodeAttributes` silently doing nothing. `mutableNodeAttrsSchema` was a union of three fully optional objects, so it always matched on its first member and stripped the keys the other two owned: running an action through `actionSchema` first, which is the documented path for untrusted payloads, turned every tabset and row attribute update into a no-op with `attrs: {}`. It is now one all-optional object holding every mutable key of every node kind, so nothing is stripped at the parse boundary, and the reducer validates the payload against the target node's own schema before writing it, so a tabset attribute can no longer land on a row. `MutableNodeAttrs` only gains optional keys, and the keys the node kinds share declare the same type on both sides, so nothing widened.

## 0.5.2

### Patch Changes

- 469da4c: Carry a collapsing row's `min`, `max` and `snap` onto the child that replaces it in `normalize`. Only `weight` was carried, so a sized container silently lost its constraints on load and the loss was persisted.
- 863fcdf: Collapse the layout-tree queries onto one traversal. `findRow`, `findAttributedNode`, `findTabsetParent`, `collectTabsetsInRow`, `collectIdsInRow` and both tabset removals each carried their own copy of the same recursion; they now share a single `walk`. Public API is unchanged. The copies had drifted in the order they visited a row's own tabsets versus its nested rows, so a layout with duplicate node ids (which the builder and the parser already warn about) can now resolve an id to a different duplicate than before.

## 0.5.1

### Patch Changes

- aaeaf21: Ship unminified ESM so downstream bundlers (Vite/esbuild dep pre-bundling) process the package correctly; fixes a `ReferenceError: hasSharedManager is not defined` in consumer dev servers. The consuming app minifies once at its own build.

## 0.5.0

### Minor Changes

- 6ab3d24: Floating panels. A panel can float out of the docked layout into a draggable, resizable overlay and dock back, FlexLayout style — in-app, not a separate window.

  **Core.** Floats are first-class model nodes: `Dashfoo` gains an optional `floats: FloatNode[]`, each owning its own `RowNode` layout subtree, an in-app `geometry`, its own unique `name` ("Panel", "Panel 1", …, assigned when floated; renames are deduped), and an optional `minimized` flag, so floated panels serialize and self-heal like docked ones. New actions — `floatTab`, `floatTabset`, `dockFloat`, `moveFloat`, `setFloatMinimized`, `renameFloat` — plus a `floatNode` builder and tree helpers (`collectRoots`, `findFloat`, `findRootContaining`). Every existing action and `normalize` span all roots (main layout + floats), so a tab can move between a float and the main layout; `normalize` drops a float once its last panel leaves; `dockFloat` restores a float as its own panel (all tabs grouped) by default; and `stackModel` flattens only the main layout (floats pass through, so the compact view never duplicates a floated panel).

  **React.** `DashfooLayout` gains a `floatable` prop that adds a per-tabset float control and renders floating panels; the imperative handle gains `floatTab(tabId)` / `dockFloat(floatId)`. Each float renders in the SAME React tree (no window, no portal) and shares one drag manager with the docked layout, so app context, events, styling, and **dragging tabs into and out of a float** all just work. The viewport-fixed overlay lets a float be dragged anywhere on the page; edge/corner handles resize it (one `moveFloat` per gesture); the window title shows the float's own name and is double-click renamable (`renameFloat`); a minimize control collapses it to a draggable chip (`setFloatMinimized`); and "Dock back" returns it as its own panel. Clicking anywhere in a float raises it above the others, and floats honor the `editable` umbrella — under `editable={false}` a float is static (selectable content and raise-to-front, but no move, resize, rename, minimize, or dock-back). New `Layout.FloatLayer` and `Tabset.FloatButton` for hand-built layouts — `Tabset.FloatButton` hides and warns when no `Layout.FloatLayer` is present.

  **Theme.** Floating-panel chrome for `[data-dashfoo="float"]` — an elevated window frame, a draggable title bar with grip + title, minimize and dock-back controls, resize handles, and the minimized chip — with the float button matching the maximize control.

## 0.4.0

### Minor Changes

- bd4dbda: Configurable magnetic snap points for split resize. Set `snap` on `DashfooLayout` (or `global.snap` in the model, or per-row via a `RowNode`'s `snap`) and the dragged boundary pulls onto a grid while the pointer is within `threshold` percent (default `4`), sticking until it leaves the threshold and committing as a single undo step on release. The grid is the union of `step` (multiples of a fixed percent) and `divisions` (even splits — multiples of `100/d`, where `d` is the number, or `"panels"` to divide by the row's panel count, so a 3-panel row snaps to thirds and a 4-panel row to quarters). The panels glide smoothly onto the snap line (`--dashfoo-snap-transition`, scoped to the snapping group so free-drag tracking stays 1:1 with the pointer) and the active splitter highlights (`data-dashfoo-snapped`, themed by `--dashfoo-snap`) while a snap is engaged — both honor `prefers-reduced-motion`. `{ step: 0 }` on a row opts it out of an inherited default; snapping is locked off in compact mode.

  The engine adds the pure `snapSizes` / `resolveSnapTargets` / `snapEnabled` helpers and a `SnapConfig` (`snapSchema`) on `globalAttributesSchema` and `rowNodeSchema`; built on rrp's continuous `onLayoutChange` + `setLayout`, with `onLayoutChanged` committing the snapped weights.

### Patch Changes

- c42802b: `moveTabset` center merge now selects the merged-in tab. When a whole tabset is dragged onto another with a center drop, the target's `selected` follows the source's previously-visible tab in the merged array (matching `addNode`/`moveNode` center behavior), so the tab the user was looking at stays visible after the merge instead of jumping to the target's prior selection.

## 0.3.0

### Minor Changes

- 301dcce: Add `dockZonePolygons(rect, opts?)`: enumerates the full hit-region partition behind `resolveDockTarget` as five polygons (inner center rect + four edge trapezoids with diagonal seams). Shares the band default with `resolveDockTarget`, so a painted map always agrees with the live hit-test. New `DockZone` type exported.
- 1439a72: Static layouts: editing can now be disabled.
  - `@dashfoo/react`: new `editable` prop (default `true`) on `DashfooLayout` and `Layout.Root` — `false` turns off every structural edit at once (tab/tabset drag, close, rename, splitter resize, external drops) while tab selection, maximize, the overflow menu, and the imperative ref API keep working. New granular flags `resizableSplits` and `draggableTabs` (both default `true`); a non-editable layout also rejects drops at the adapter level, so external-source drags under a shared `DashfooDragProvider` can't land in it. Toggleable at runtime without remounting.
  - `@dashfoo/core`: new optional global attributes `enableSplitResize` (backs splitter resizing) and `tabEnableDrag` (tree-wide default behind `tab.enableDrag`).
  - `@dashfoo/theme`: disabled splitters (`[data-separator="disabled"]`) keep their gutter size but lose the grab pill and resize cursor; a tab without a close control gets symmetric padding so the label no longer sits lopsided.

## 0.2.0

### Minor Changes

- 7dcc411: External drag sources: drag new tabs into a layout from outside it (a widget list, a palette). `@dashfoo/react` adds `DashfooDragProvider` — sharing one drag manager between a layout and outside sources — and `useExternalTabSource({ createTab, label, disabled })`, which registers any element as a drag source. `@dashfoo/core`'s `dragDockMachine` gains an `external` drag subject that commits the existing `addNode` action on drop, carrying the `TabNode` returned by `createTab` (validated against the tab schema at drag start).
- 7dcc411: Upgrade zod to v4. Schema behavior is unchanged for valid payloads; invalid-payload error messages follow zod 4's wording.

### Patch Changes

- 7dcc411: Bound the undo history to the most recent 100 steps. Every action snapshots the full model; an unbounded `past` grew memory for the life of a session.

## 0.1.0

### Minor Changes

- 7e76a84: Add model and React support for row/tabset min and max sizes, plus a default tabset minimum size.
- 7e76a84: remove the unused migration machinery: `migrate` and `CURRENT_VERSION` are no longer exported, and the model's `version` field is pinned to `1` by the schema (`z.literal(1)`), so payloads in any other format fail validation
