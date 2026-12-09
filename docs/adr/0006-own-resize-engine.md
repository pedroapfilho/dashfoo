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
  flex: var(--dashfoo-pane-grow) 1 var(--dashfoo-pane-basis);
  min-width: var(--dashfoo-pane-min, 0px);
  max-width: var(--dashfoo-pane-max, none);
}
```

A weighted pane is `flex: <weight> 1 0px`. A sized pane is
`flex: 0 1 <size>`. A collapsed pane is `flex: 0 0 auto`, which is exactly its
tab strip, or `flex: 0 0 <collapsedSize>`. Constraints are `min-width` /
`max-width` (or the height pair). The browser does the layout, including on
container resize, with no JavaScript and no `ResizeObserver`.

This is what makes server rendering work: the HTML carries the sizes, so a
layout that fits is painted where it stays. Two things are still measured
after mount, and both only matter in a split too small for its minimums: the
gutter that the yielding minimums subtract, and which collapsible panes
collapse to fit.

`groupResizeBehavior` mostly falls out of the unit: a `px` or `rem` size holds
its pixels while the split has room, a weight or a `%` size keeps its share.
Unlike rrp's `preserve-pixel-size`, a sized pane still shrinks toward its
minimum once the split runs out of room.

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
   the pane elements' own `flex-grow` and `flex-basis`. No read follows a
   write. React is not involved, except in the one frame where a drag crosses
   a collapse, which re-renders that tabset as its strip.
3. **On release**, it removes those two properties and dispatches one
   `adjustSplit` carrying everything the gesture changed: the weights, the
   definite sizes, and every collapse or expand it crossed, so the split lands
   exactly where it was released. `settleSplit` converts pixels back into the
   model's terms: sized nodes keep their unit, weighted nodes keep the scale
   the row already used.

The live values go on `flex-grow` and `flex-basis` because React renders
neither: it never has to reconcile them, and removing them hands the split
back to the model in one step. A controlled host that rejects the action gets
its old layout back for free. They are deliberately not custom properties.
Custom properties inherit, so changing one on a pane restyles the pane's whole
subtree on every frame; the first version of this engine did that and spent
five times longer in style recalculation than rrp on a content-heavy layout.

The gesture is not an XState machine. ADR 0002 keeps machines for lifecycles
with real branching (the drag/dock machine). A resize session has two states
and no guards, the same shape as the float gesture, and is written the same way.

### The splitter

`data-dashfoo="splitter"` is the WAI-ARIA window splitter: `role="separator"`,
focusable, with `aria-orientation`, `aria-controls`, and a name taken from the
pane before it ("Resize Files"). `aria-valuenow/min/max` are that pane's share
of the split. The server renders an estimate from the weights; the splitter
that has focus, the one assistive technology reads, reports the measured value
and the limits `Home` and `End` would reach, and goes back to the estimate on
blur.

- **Keyboard**: arrows move the boundary 5% of the split. An arrow ignores the
  drag threshold, as rrp's does: a pane at its minimum collapses and a
  collapsed one opens on the first press, where a 5% step would otherwise fall
  short of the threshold and do nothing. `Home` and `End` take the boundary as
  far as the panes allow, which collapses a collapsible pane at the limit, as
  the APG window-splitter pattern and rrp both do. `Enter` collapses or expands
  the pane before the splitter, the one `aria-controls` names. `F6` and
  `Shift+F6` move focus between the splitters of a split. Each key press is one
  committed action, so undo steps match key presses.
- **Double click** shares the space of the two panes beside the splitter
  evenly. Only those two move: nothing is pushed, collapsed or snapped, and it
  does nothing beside a collapsed or locked pane. rrp resets to `defaultSize`
  and VS Code's grid to a preferred size, falling back to distributing evenly;
  dashfoo has no preferred size beside the live one, so it is the fallback.
- **Hit area**: a pseudo-element `--dashfoo-splitter-hit` wide, 10px for a
  mouse and 20px under `@media (pointer: coarse)`. It is CSS, so a theme can
  change it and there is no pointer-type sniffing in JavaScript.
- **Crossings**: a press within the hit area of a splitter of the other axis
  starts both sessions, so dragging a corner or a T moves two splits.
- **Cursor**: pointer capture keeps the events and the splitter's own CSS
  cursor wherever the pointer goes. No global stylesheet is injected. Past a
  limit the splitter carries `data-dashfoo-limit` (`left`, `right`, `up`,
  `down`: the way the pointer overshot) and `styles.css` points the cursor the
  only way it can still go, as rrp does.
- **How a gesture ends**: always with what the last frame showed. A
  `pointercancel`, a lost capture, or a move with no button held (the release
  happened behind a native dialog or a context menu) commits that layout
  instead of reverting it, which is what rrp settled on: the position of those
  events means nothing, and snapping the panes back is the surprise. A split
  that is mid-gesture takes no second one. A gesture whose split changes under
  it (a pane closed or added while it runs) is dropped: it measured panes that
  are no longer the ones on screen.
- **Right to left**: a horizontal split read right to left flips the delta.
- **Preview**: `resizePreview="splitter"` moves only the splitter (a
  `transform`, so no layout at all during the drag) and resizes on release.
- **Snap**: the existing snap grid runs on the same per-frame result. A key
  press never gets stuck on a line: an arrow step shorter than the snap
  threshold moves unsnapped, and `Home` / `End` go to the limit itself.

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
moves on a production build in Chromium, with the CPU throttled 4x so the cost
of a frame is visible. It reads React commits from the DevTools hook and
timings from the CDP `Performance` domain, in two scenarios: the demo as it is
(light), and with 3,000 extra elements in every tab panel (heavy). Each number
is the median of three runs, each the median of seven drags, with the two
builds alternating on the same machine. The baseline is main, on rrp 4.24.

| Per 240-move drag      | Light: rrp | Light: own | Heavy: rrp | Heavy: own |
| ---------------------- | ---------- | ---------- | ---------- | ---------- |
| React commits          | 240        | 0          | 240        | 0          |
| Script time            | 241 ms     | 114 ms     | 296 ms     | 142 ms     |
| Style recalc time      | 211 ms     | 197 ms     | 260 ms     | 258 ms     |
| Layout time            | 123 ms     | 128 ms     | 1477 ms    | 1590 ms    |
| Total main-thread time | 1098 ms    | 955 ms     | 6053 ms    | 6008 ms    |
| Frame time, p95        | 16.8 ms    | 16.8 ms    | 16.7 ms    | 16.8 ms    |

What that says: the React work is gone and scripting is about half in both
scenarios. On the light layout that is a 13% lower total. On the heavy one the
totals are level: layout alone is a quarter of that time, the same job for both
engines, while scripting is 2 to 5% of it. Style time is level with rrp. Layout
time on the heavy layout read 8% higher than rrp in these counters, but a
DevTools trace of the same drag does not show it: `Layout` is 1528 ms for this
engine against 1531 to 1546 ms for rrp, with the main-frame total 6% lower
(6038 ms against 6419 to 6471 ms) and half as many elements restyled.

The trace also says where a heavy frame goes: paint is 58% of the main-frame
time and layout 25%, both the browser reflowing and repainting the content of
the resized panes, and all JavaScript together is about 5%. So the engine has
little left to give there. What does is not doing that work per frame at all:
`resizePreview="splitter"` moves only the splitter and lays the panes out once,
on release.

The first version of this engine wrote the live sizes as custom properties
and lost this comparison: 1513 ms of style recalculation on the heavy layout
against 274 ms for rrp, and a p95 frame of 33 ms. An earlier table in this ADR
put its higher total down to noise. It was this regression: style time was not
measured then, which is why the benchmark now reports it and has a heavy
scenario.

The dependency removed is 249 kB of ESM (69 kB gzip) before tree-shaking. The
engine that replaces it adds about 3.6 kB gzip across `@dashfoo/react` and
`@dashfoo/core`.

## Parity with react-resizable-panels 4.27

Resize engine:

| rrp                                                | dashfoo                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| horizontal / vertical, nested groups               | had: `RowNode.orientation`, nested rows                                |
| `defaultLayout`, `defaultSize`                     | the model: `weight`, and now `size`                                    |
| units (px, %, em, rem, vh, vw)                     | had for `min` / `max`; now also `size`, `collapsedSize`, threshold     |
| `collapsible`                                      | had                                                                    |
| `collapsedSize`, `collapsedThreshold`              | added: `collapsedSize`, `collapseThreshold`                            |
| `groupResizeBehavior`                              | added: follows from the unit of `size`, while the split has room       |
| panel `disabled`                                   | added: `enableResize: false`                                           |
| group `disabled`                                   | had: `resizableSplits`, `editable`, `global.enableSplitResize`         |
| conditional panels                                 | had: the tree is the model                                             |
| `onLayoutChange` (live)                            | added: `onResize`                                                      |
| `onLayoutChanged` (commit)                         | had: `onModelChange(model, action)`                                    |
| `role="separator"` + ARIA values                   | added, owned                                                           |
| keyboard: arrows, Home, End, Enter                 | added                                                                  |
| double-click reset                                 | added, as "share evenly" between the two panes: no preferred size yet  |
| `resizeTargetMinimumSize` coarse / fine            | added: `--dashfoo-splitter-hit` in CSS                                 |
| intersecting separators                            | added                                                                  |
| `resizePreviewMode`                                | added: `resizePreview`                                                 |
| cursor during drag                                 | added: pointer capture                                                 |
| right to left                                      | added                                                                  |
| `data-resizing`                                    | added: `data-dashfoo-resizing` on the row                              |
| persistence (`useDefaultLayout`)                   | had: `persist` adapters                                                |
| no flash on SSR                                    | added: sizes are in the server HTML                                    |
| imperative `collapse` / `expand` / `resize`        | had `collapseTabset` / `expandTabset`; added `resize`                  |
| imperative `getLayout` / `setLayout`               | had: `getModel()` / `dispatch({ type: "adjustSplit" })`                |
| `meta.isUserInteraction`, `requestedLayout`        | skipped: nothing is measured into the model, so there is no other kind |
| `disableCursor`                                    | skipped: the cursor is one CSS rule, override it                       |
| `SeparatorOverlay`, per-separator `preview`        | skipped: the real splitter moves, style `[data-dashfoo-resizing]`      |
| `disableDoubleClick`                               | skipped: no request for it yet                                         |
| `snapBehavior`, per-panel `snapSizes`              | skipped: dashfoo snaps to a row grid (`snap`), on drag                 |
| per-panel `onResize`, `getSize()`, `useIsResizing` | skipped: `onResize` reports the split; observe your own element for px |
| `useGroupRef` / `usePanelRef` / `useParent*`       | skipped: one handle and `useLayout` / `useTabset` cover them           |
| edge-specific cursors at a limit                   | added: `data-dashfoo-limit` on the splitter                            |
| F6 between separators                              | added                                                                  |
| keyboard collapse and expand at the minimum        | added: an arrow ignores the drag threshold                             |
| commit on `pointercancel` or a missed release      | added: a gesture always ends with what the last frame showed           |
| one drag at a time                                 | added, per split: other splits can still be dragged by another pointer |
| occlusion checks for separators under a dialog     | not needed: events are on the splitter, so the browser hit-tests it    |
| window `blur` / `pagehide` ending a drag           | skipped: pointer capture plus the no-button check cover a lost release |
| `Grid` / `Cell` / `Gridline`                       | follow-up at most: a 2D track grid is a different model (ADR 0001)     |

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
- Pixel minimums yield in proportion when a split is too small for them. One
  minimum in a relative unit turns the yield off for its whole row (each pane
  then keeps its own minimum and the row clips), and a pane collapsed to its
  tab strip, rather than to a declared `collapsedSize`, is not subtracted from
  the space that yields. Proportional yield across units needs a division of
  lengths CSS does not have everywhere yet. Marked as a shortcut in
  `layout/pane-style.ts`.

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
