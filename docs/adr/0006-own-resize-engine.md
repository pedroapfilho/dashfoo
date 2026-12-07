# ADR 0006 — Own the resize engine

## Status

Accepted · 2026-12-07. Supersedes the `react-resizable-panels` half of
[ADR 0005](./0005-dnd-kit-04-and-rrp-v4.md). The dnd-kit half of ADR 0005 stands.

## Context

ADR 0005 put split resizing on `react-resizable-panels` (rrp) v4 behind one
adapter file. That bought a working resize early. It also left dashfoo with two
owners for one fact, the size of a pane:

- The model said `weight: 2`. rrp held its own percentage layout in its own
  store, measured the group on mount, and reported that measurement back. The
  adapter existed mostly to keep the two in step: a `syncing` state to swallow
  rrp's echo of our own `setLayout`, a rule to ignore every non-user
  `onLayoutChanged`, and a collapse hook that called `collapse()`, checked
  whether rrp had refused, and forced the layout when it had.
- rrp sizes panels in JavaScript. Pixel constraints need the group's measured
  size, so the server cannot render them and the first client frame corrects
  the layout. Each pointer move ran through rrp's store and re-rendered the
  group through React.
- Since 4.14 rrp ships its own `Workspace` docking layer (tabs, tabsets,
  popouts). dashfoo was depending on a library that now does the same job with
  a different model.

The reason ADR 0005 gave against hand-rolling ("pointer capture, touch,
keyboard and ARIA are expensive to get right") still holds. What changed is
that floats already use a hand-written pointer gesture
(`float/use-float-gesture.ts`), so that cost was already being paid, and the
split is the simpler of the two gestures: one axis, one boundary.

## Decision

**dashfoo owns split resizing. `react-resizable-panels` is removed.** The math
is pure and lives in `@dashfoo/core`; `@dashfoo/react` renders the split from
the model with CSS and runs the pointer and keyboard gestures.

### The model is the layout

Every size is an attribute of a model node. There is no second store and
nothing is measured into the model.

| Attribute           | On          | Meaning                                                                                      |
| ------------------- | ----------- | -------------------------------------------------------------------------------------------- |
| `weight`            | row, tabset | Share of the space left after sized siblings. The default.                                   |
| `size`              | row, tabset | A definite length (`px`, `%`, `em`, `rem`, `vh`, `vw`) the node keeps when its split resizes |
| `min` / `max`       | row, tabset | Constraints, in the same units                                                               |
| `collapsible`       | tabset      | May collapse, by button, by `Enter` on its splitter, or by dragging past `min`               |
| `collapsedSize`     | tabset      | Its size while collapsed. Without one it shrinks to its tab strip                            |
| `collapseThreshold` | tabset      | How far past `min` a drag goes before it collapses. Default: half way to the collapsed size  |
| `enableResize`      | row, tabset | `false` locks the node: no splitter resizes it, directly or by pushing through a sibling     |

The builders take a number (pixels) or a CSS length string for every one of
them: `tabset(tabs, { size: "18rem", min: 160, collapsible: true })`.

### Rendering is CSS, from the model

A row is a flex container. Each child is a `data-dashfoo="pane"` whose inline
style is four custom properties computed from the model and nothing else:

```css
[data-dashfoo="pane"] {
  flex: var(--dashfoo-pane-live-grow, var(--dashfoo-pane-grow)) 1
    var(--dashfoo-pane-live-basis, var(--dashfoo-pane-basis));
  min-width: var(--dashfoo-pane-min, 0px);
  max-width: var(--dashfoo-pane-max, none);
}
```

A weighted pane is `flex: <weight> 1 0px`. A sized pane is
`flex: 0 1 <size>`. A collapsed pane is `flex: 0 0 auto`, which is exactly its
tab strip, or `flex: 0 0 <collapsedSize>`. Constraints are `min-width` /
`max-width` (or the height pair). The browser does the layout, including on
container resize, with no JavaScript and no `ResizeObserver`.

This is what makes server rendering exact: the HTML carries the sizes, so
there is no measured correction and no layout shift on hydration.

`groupResizeBehavior` falls out of the unit: a `px` or `rem` size is "preserve
pixel size", a weight or a `%` size is "preserve relative size".

### A resize is one measurement, arithmetic, and one action

`resizeSplit(panes, sizes, boundary, delta)` in core is the whole algorithm: a
pure function from the layout the gesture started with and a pixel delta to a
new layout. It moves space nearest pane first, stops at minimums and maximums,
pushes through a pane at its limit into the next one, skips locked panes, and
collapses or expands a collapsible pane past its threshold. Because it always
starts from the gesture's first layout, a pane that collapsed comes back when
the pointer does.

The React side (`layout/split-*.ts`) does three things around it:

1. **On press**, `measureSplit` reads everything once: pane sizes, the font
   sizes and viewport that units resolve against, writing direction, CSS zoom.
2. **On each animation frame**, it calls `resizeSplit` and writes the result to
   `--dashfoo-pane-live-grow` / `--dashfoo-pane-live-basis` on the pane
   elements. No read follows a write. React is not involved.
3. **On release**, it removes the live properties and dispatches one action:
   `adjustSplit`, or `setTabsetCollapsed` when the drag crossed a collapse.
   `settleSplit` converts pixels back into the model's terms: sized nodes keep
   their unit, weighted nodes keep the scale the row already used.

The live properties are separate from the ones React renders so that React
never has to reconcile them and removing them hands the split back to the
model in one step. A controlled host that rejects the action gets its old
layout back for free.

The gesture is not an XState machine. ADR 0002 keeps machines for lifecycles
with real branching (the drag/dock machine). A resize session has two states
and no guards, the same shape as the float gesture, and is written the same way.

### The splitter

`data-dashfoo="splitter"` is the WAI-ARIA window splitter: `role="separator"`,
focusable, with `aria-orientation`, `aria-controls`, `aria-valuenow/min/max`
and an accessible name.

- **Keyboard**: arrows move the boundary 5% of the split, `Home` and `End` take
  it as far as the panes allow, `Enter` toggles the collapsible pane beside it.
  Each key press is one committed action, so undo steps match key presses.
- **Double click** shares the space of the two panes beside it evenly.
- **Hit area**: a pseudo-element `--dashfoo-splitter-hit` wide, 10px for a
  mouse and 20px under `@media (pointer: coarse)`. It is CSS, so a theme can
  change it and there is no pointer-type sniffing in JavaScript.
- **Crossings**: a press within the hit area of a splitter of the other axis
  starts both sessions, so dragging a corner or a T moves two splits.
- **Cursor**: pointer capture keeps the events and the splitter's own CSS
  cursor wherever the pointer goes. No global stylesheet is injected.
- **Right to left**: a horizontal split read right to left flips the delta.
- **Preview**: `resizePreview="splitter"` moves only the splitter (a
  `transform`, so no layout at all during the drag) and resizes on release.
- **Snap**: the existing snap grid runs on the same per-frame result.

### API

Declaring sizes is the common case and it is one line on a node. Everything
else goes through what dashfoo already had:

| Need                      | rrp                                                    | dashfoo                                                         |
| ------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| Declare sizes             | props on `<Panel>` at every call site                  | attributes on the node, once, in the model                      |
| Persist                   | `useDefaultLayout` + `storage` + `panelIds`            | the existing `persist` adapters; sizes are in the model         |
| Commit callback           | `onLayoutChanged(layout, meta)`                        | `onModelChange(model, action)`                                  |
| Live callback             | `onLayoutChange(layout)`                               | `onResize(event)`                                               |
| Veto or rewrite           | none                                                   | `onAction(action)`                                              |
| Imperative                | a ref per panel and per group                          | one `DashfooHandle`: `resize`, `collapseTabset`, `dispatch` ... |
| Undo                      | none                                                   | one history step per gesture or key press                       |
| Ignore mount measurements | check `meta.isUserInteraction`                         | nothing to ignore: nothing is measured into the model           |
| Build your own layout     | compose `Group` / `Panel` / `Separator` with own state | `Layout.Rows` with `renderTabset`, or core's `resizeSplit`      |

The low-level escape hatch is public in `@dashfoo/core`: `resizeSplit`,
`settleSplit`, `collapseToFit`, `yieldMinimums`, `toPixels`, `fromPixels` and
`toCssLength` are framework-free, tested without a DOM, and enough to build a
resizable split on any renderer.

## Measured

`pnpm --filter demo-vite bench:resize` drags a splitter through 240 pointer
moves on a production build in Chromium and reads React commits from the
DevTools hook and timings from the CDP `Performance` domain. Median of three
runs, each the median of five drags, same machine, alternating builds:

| Per 240-move drag      | rrp 4.24 | own engine |
| ---------------------- | -------- | ---------- |
| React commits          | 240      | 0          |
| Script time            | 65.5 ms  | 34.9 ms    |
| Layout time            | 30.7 ms  | 30.1 ms    |
| Layouts                | 239      | 239        |
| Frame time, p95        | 16.7 ms  | 16.7 ms    |
| Total main-thread time | 296 ms   | 314 ms     |

What that says: the React work is gone and scripting is about half. Layout
cost is unchanged, because the browser still has to lay out the panes it
resizes. Total main-thread time is within run-to-run noise (about ±20 ms), and
both builds hold 60 Hz on the demo, whose panels are cheap to render. The gap
grows with what a commit costs in the host app.

The dependency removed is 249 kB of ESM (69 kB gzip) before tree-shaking. The
engine that replaces it adds about 3.6 kB gzip across `@dashfoo/react` and
`@dashfoo/core`.

## Parity with react-resizable-panels 4.27

Resize engine:

| rrp                                                 | dashfoo                                                                |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| horizontal / vertical, nested groups                | had: `RowNode.orientation`, nested rows                                |
| `defaultLayout`, `defaultSize`                      | the model: `weight`, and now `size`                                    |
| units (px, %, em, rem, vh, vw)                      | had for `min` / `max`; now also `size`, `collapsedSize`, threshold     |
| `collapsible`                                       | had                                                                    |
| `collapsedSize`, `collapsedThreshold`               | added: `collapsedSize`, `collapseThreshold`                            |
| `groupResizeBehavior`                               | added: follows from the unit of `size`                                 |
| panel `disabled`                                    | added: `enableResize: false`                                           |
| group `disabled`                                    | had: `resizableSplits`, `editable`, `global.enableSplitResize`         |
| conditional panels                                  | had: the tree is the model                                             |
| `onLayoutChange` (live)                             | added: `onResize`                                                      |
| `onLayoutChanged` (commit)                          | had: `onModelChange(model, action)`                                    |
| `role="separator"` + ARIA values                    | added, owned                                                           |
| keyboard: arrows, Home, End, Enter                  | added                                                                  |
| double-click reset                                  | added, as "share evenly": a model that is the source has no default    |
| `resizeTargetMinimumSize` coarse / fine             | added: `--dashfoo-splitter-hit` in CSS                                 |
| intersecting separators                             | added                                                                  |
| `resizePreviewMode`                                 | added: `resizePreview`                                                 |
| cursor during drag                                  | added: pointer capture                                                 |
| right to left                                       | added                                                                  |
| `data-resizing`                                     | added: `data-dashfoo-resizing` on the row                              |
| persistence (`useDefaultLayout`)                    | had: `persist` adapters                                                |
| no flash on SSR                                     | added: sizes are in the server HTML                                    |
| imperative `collapse` / `expand` / `resize`         | had `collapseTabset` / `expandTabset`; added `resize`                  |
| imperative `getLayout` / `setLayout`                | had: `getModel()` / `dispatch({ type: "adjustSplit" })`                |
| `meta.isUserInteraction`, `requestedLayout`         | skipped: nothing is measured into the model, so there is no other kind |
| `disableCursor`                                     | skipped: the cursor is one CSS rule, override it                       |
| `SeparatorOverlay`, per-separator `preview`         | skipped: the real splitter moves, style `[data-dashfoo-resizing]`      |
| `disableDoubleClick`                                | skipped: no request for it yet                                         |
| `snapBehavior`, per-panel `snapSizes`               | skipped: dashfoo snaps to a row grid (`snap`), on drag                 |
| per-panel `onResize`, `getSize()`, `useIsResizing`  | skipped: `onResize` reports the split; observe your own element for px |
| `useGroupRef` / `usePanelRef` / `useParent*`        | skipped: one handle and `useLayout` / `useTabset` cover them           |
| edge-specific cursors at a limit, F6 between splits | skipped: small, not asked for                                          |
| `Grid` / `Cell` / `Gridline`                        | follow-up at most: a 2D track grid is a different model (ADR 0001)     |

Workspace layer, where dashfoo already covers most of it:

| rrp Workspace                                                 | dashfoo                                               |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| model, normalization, versioning                              | had                                                   |
| floating tabsets, maximize, collapse, drag handle, close      | had                                                   |
| `dragGroup`, `disableDragBetweenApps`, `onTearOff`            | had: `dragGroup`, `dragGroupScope`, `onTearOff`       |
| `onBeforeModelChange`                                         | had, as a superset: `onAction`                        |
| `hiddenTabBehavior`, `tabRemovalSelectionBehavior`            | had: `keepMounted`, `tabSetSelectOnRemove`            |
| tab list overflow and free space                              | had, plus a built-in overflow menu                    |
| Delete closes the focused tab                                 | added                                                 |
| `closeTabset`, `moveTab`, `moveTabset` on the handle          | added                                                 |
| `className` / `id` on the root                                | added to the types (they already worked)              |
| `classNames` / `styles` maps, root `style`                    | skipped: ADR 0004                                     |
| keyboard tab moves with live-region announcements             | follow-up: needs its own interaction model (ADR 0005) |
| `usePopoutWindows`                                            | follow-up: today a documented recipe on `onTearOff`   |
| `copyTab` / `copyTabset`, `acceptExternalDrop`                | follow-up                                             |
| `tabPlacement` left / right                                   | follow-up                                             |
| tab content kept mounted across a move between tabsets        | follow-up: trades away inline server rendering        |
| `renderDragPreview`, `disableDrop` predicate, `keepWhenEmpty` | follow-up, small                                      |

## Consequences

- One owner for size. The sync code is gone: no `syncing` state, no echo
  filtering, no forced layouts.
- The `data-separator` and `data-panel` attributes rrp stamped are gone.
  Splitters are `[data-dashfoo="splitter"]`, disabled ones add
  `[data-disabled]`, and panes are `[data-dashfoo="pane"]`.
- dashfoo now owns the pointer, keyboard and ARIA behaviour of the splitter and
  has to keep it correct. It is covered by unit tests on the math, component
  tests on the gestures, and Playwright on three browsers.
- A minimum in a relative unit, or one beside a collapsed pane, does not yield
  when the split is too small for it. Pixel minimums do. Marked as a shortcut
  in `layout/pane-style.ts`.

## Alternatives considered

1. **Keep rrp and upgrade to 4.27.** Rejected. It keeps two owners for size,
   keeps the layout in JavaScript, and deepens a dependency on a library that
   now competes with dashfoo's own docking layer.
2. **Own the gesture but keep sizing in JavaScript**, as rrp does. Rejected.
   It needs a `ResizeObserver` and a measured correction on every row, and the
   server still cannot render pixel sizes.
3. **CSS grid tracks instead of flex.** Rejected. `minmax()` covers the same
   cases, but a collapsed pane sized by its own content and a per-pane live
   override are simpler as flex items.
