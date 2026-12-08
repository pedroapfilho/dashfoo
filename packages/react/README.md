# @dashfoo/react

The React layer for dashfoo: a headless docking-layout component in the
FlexLayout / VS-Code mold: tiled, resizable, tabbed regions with drag-to-dock,
maximize, close, and inline rename.

"Headless" is the whole point. `@dashfoo/react` renders semantic markup tagged
with `data-dashfoo="..."` attributes and applies **zero** visual styling. It
sizes and positions nodes (flex, percentages, the resize handles) and wires up
roles, focus, and keyboard behavior. Everything you can see (color, borders,
radius, spacing, the look of a tab or a dock indicator) is yours to write
against the `data-dashfoo` selectors. The package owns the geometry; you own the
paint.

It builds on three pieces:

- **Its own resize engine** for splitters: CSS lays the split out from the model, a pointer gesture writes sizes straight to the DOM, and the math is pure functions in `@dashfoo/core` ([ADR 0006](../../docs/adr/0006-own-resize-engine.md)).
- **[@dnd-kit/dom](https://github.com/clauderic/dnd-kit) 0.5**, the framework-agnostic core (no React bindings), for drag (touched only by the drag adapter in `src/drag/`, which a lint guard enforces; pointer-only). Tabsets are dnd-kit droppables behind a custom occlusion-aware collision detector; the preview chip rides the Feedback plugin's `overlay` accessor.
- **[@dashfoo/core](https://www.npmjs.com/package/@dashfoo/core)** for the document: a zod schema, a pure reducer, the undo/redo history, and the XState machine that drives the drag lifecycle.

## Install

```bash
pnpm add @dashfoo/react @dashfoo/core react react-dom
```

React 18.3+ or 19 is a peer dependency.

Import `@dashfoo/react/styles.css` once in your app entry, before your theme.
It supplies layout structure, resize handles, and drag indicators in the
`dashfoo-structure` cascade layer. Floating and docking geometry is passed through
CSS custom properties. Use `className` to style the layout root.

## Quick start

A tab's `component` field is a string key. Map those keys to React components
through the `components` registry; each component receives the live `TabNode`.

```tsx
import { DashfooLayout } from "@dashfoo/react";
import type { TabNode } from "@dashfoo/core";
import { model, row, tabset, tab } from "@dashfoo/core";

// Optional default skin; without it the chrome is unstyled (headless).
import "@dashfoo/react/styles.css";
import "@dashfoo/theme/dashfoo.css";

const startingModel = model(
  row([tabset([tab("editor", "Editor"), tab("preview", "Preview")], { id: "ts1" })]),
);

const Editor = ({ node }: { node: TabNode }) => <div>editing {node.name}</div>;
const Preview = ({ node }: { node: TabNode }) => <div>preview of {node.name}</div>;

export const App = () => (
  <DashfooLayout defaultModel={startingModel} components={{ editor: Editor, preview: Preview }} />
);
```

The `model` / `row` / `tabset` / `tab` builders come from `@dashfoo/core`; they
produce the same plain object you could write by hand. If you don't import
`@dashfoo/theme`, the chrome remains unstyled: the container is
`[data-dashfoo="layout"]` with `display: flex; height: 100%; width: 100%`; give it
a sized parent and add your CSS (see the [attribute reference](#data-dashfoo-attribute-reference)).

## `DashfooLayout` props

| Prop                      | Type                                                                    | Default    | Description                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model`                   | `Dashfoo`                                                               | (none)     | Controlled document. When set, the prop is the source of truth.                                                                                                                                                                                                                                                                                                                                                                             |
| `defaultModel`            | `Dashfoo`                                                               | (none)     | Uncontrolled initial document. The component owns it from there.                                                                                                                                                                                                                                                                                                                                                                            |
| `onModelChange`           | `(model: Dashfoo, action?: Action) => void`                             | (none)     | Called after every change with the next model and the action that caused it.                                                                                                                                                                                                                                                                                                                                                                |
| `components`              | `Record<string, ComponentType<{ node: TabNode }>>`                      | (none)     | Registry mapping `tab.component` keys to components.                                                                                                                                                                                                                                                                                                                                                                                        |
| `factory`                 | `(tab: TabNode) => ReactNode`                                           | (none)     | Render override. When provided, it resolves every tab and `components` is ignored.                                                                                                                                                                                                                                                                                                                                                          |
| `persist`                 | `string \| { key; storage?; debounceMs?; mapTab? }`                     | (none)     | Auto-save the model. The props type only accepts it alongside `defaultModel`. A bare string is a localStorage key.                                                                                                                                                                                                                                                                                                                          |
| `onAction`                | `(action: Action) => Action \| null`                                    | (none)     | Intercept each action before it commits: return it, a replacement, or `null` to veto.                                                                                                                                                                                                                                                                                                                                                       |
| `onActiveTabsetChange`    | `(id: string \| undefined) => void`                                     | (none)     | Fires when the active tabset changes.                                                                                                                                                                                                                                                                                                                                                                                                       |
| `onMaximizedTabsetChange` | `(id: string \| undefined) => void`                                     | (none)     | Fires when a tabset is maximized or restored.                                                                                                                                                                                                                                                                                                                                                                                               |
| `renderTabLabel`          | `(tab: TabNode) => ReactNode`                                           | (none)     | Override the tab label (the accessible name stays `tab.name`).                                                                                                                                                                                                                                                                                                                                                                              |
| `renderTabsetToolbar`     | `(tabset: TabsetNode) => ReactNode`                                     | (none)     | Inject custom controls into a tabset's toolbar.                                                                                                                                                                                                                                                                                                                                                                                             |
| `editable`                | `boolean`                                                               | `true`     | `false` renders a static layout: no drag, close, rename, or splitter resize. Tab selection, maximize, and the ref API keep working.                                                                                                                                                                                                                                                                                                         |
| `restructurable`          | `boolean`                                                               | `true`     | `false` freezes the tree: no tab or tabset drag, split resizing or floating. Tabs stay closable and renamable. Compact `responsive` mode forces it off.                                                                                                                                                                                                                                                                                     |
| `closableTabs`            | `boolean`                                                               | `true`     | Show the per-tab close control.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `renamableTabs`           | `boolean`                                                               | `true`     | Allow double-click inline rename.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `maximizable`             | `boolean`                                                               | `true`     | Show the tabset maximize/restore control.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `floatable`               | `boolean`                                                               | `false`    | Show a per-tabset control that floats the panel into a movable, resizable overlay, and render any floating panels. See below.                                                                                                                                                                                                                                                                                                               |
| `draggableTabs`           | `boolean`                                                               | `true`     | Allow individual tabs to be dragged between tabsets.                                                                                                                                                                                                                                                                                                                                                                                        |
| `draggableTabsets`        | `boolean`                                                               | `true`     | Let a whole tabset be dragged by its grip or the empty space in its header.                                                                                                                                                                                                                                                                                                                                                                 |
| `dragGroup`               | `string`                                                                | none       | Layouts with the same group exchange tabs and tabsets by drag, across popups and browser tabs of one origin. See [Multiple windows](#multiple-windows).                                                                                                                                                                                                                                                                                     |
| `dragGroupScope`          | `"origin" \| "app"`                                                     | `"origin"` | `"app"` keeps this layout's drags within this copy of the app.                                                                                                                                                                                                                                                                                                                                                                              |
| `edgeDocking`             | `boolean`                                                               | `true`     | Let tabs and tabsets be dropped at the layout's edges, beside everything else, as a sidebar or bottom panel.                                                                                                                                                                                                                                                                                                                                |
| `onTearOff`               | `(request: TearOffRequest) => boolean`                                  | none       | Called when a tab or tabset is released outside the window; return `true` to remove it (`tearOff`).                                                                                                                                                                                                                                                                                                                                         |
| `resizePreview`           | `"panes" \| "splitter"`                                                 | `"panes"`  | `"splitter"` moves only the splitter during a drag and resizes on release. See [Sizing and resizing](#sizing-and-resizing).                                                                                                                                                                                                                                                                                                                 |
| `onResize`                | `(event: SplitResizeEvent) => void`                                     | none       | Called on every frame of a splitter drag with the split's live pixel sizes.                                                                                                                                                                                                                                                                                                                                                                 |
| `className`, `id`         | `string`                                                                | none       | Forwarded to the layout root.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `resizableSplits`         | `boolean`                                                               | `true`     | Allow dragging the splitters; `false` disables them in place (gutters keep their size).                                                                                                                                                                                                                                                                                                                                                     |
| `keepMounted`             | `boolean \| "activity"`                                                 | `false`    | Keep inactive tab panels mounted (hidden) so their state survives a tab switch. `"activity"` renders them in a hidden React `<Activity>` instead, which keeps state but pauses their effects (React 19.2+; older React keeps them mounted and warns). The selected tab's content always server-renders.                                                                                                                                     |
| `responsive`              | `{ maxWidth: number; orientation? }`                                    | (none)     | At/below `maxWidth` (the layout's own container width) render a stacked column and lock drag + resize. View-only projection: no remount, state preserved. See below.                                                                                                                                                                                                                                                                        |
| `snap`                    | `{ step?: number; divisions?: number \| "panels"; threshold?: number }` | (none)     | Magnetic splitter snapping onto a grid: the union of `step` (multiples of a fixed percent) and `divisions` (even splits: `100/d`, or `"panels"` to divide by the row's panel count, so a 3-panel row snaps to thirds). Within `threshold` percent (default `4`) it snaps and commits on release as one undo step. Off when omitted; replaces `global.snap`; a row overrides via its own `snap` (`{}` disables). Locked off in compact mode. |

You must pass either `model` or `defaultModel`. Passing neither throws.

The capability props (`editable`, `restructurable`, `closableTabs`,
`renamableTabs`, `maximizable`, `floatable`, `draggableTabs`,
`draggableTabsets`, `dragGroup`, `dragGroupScope`, `edgeDocking`, `onTearOff`, `onResize`,
`resizableSplits`, `resizePreview`, `keepMounted`, `snap`) are the exported
`LayoutOptions` type. `DashfooLayout` passes them through to `Layout.Root`,
which takes the same type and resolves every default above in one place. With
`responsive`, the compact locks override `maximizable` and `restructurable`.

A `ref` exposes a `DashfooHandle` for imperative control:
`addTab`, `closeTab`, `closeTabset`, `moveTab`, `moveTabset`, `selectTab`, `renameTab`,
`maximizeTabset`, `collapseTabset`, `expandTabset`, `resize(nodeId, size)`, `floatTab`,
`floatTabset`, `dockFloat`, `setFloatMinimized`, `dispatch`, `getModel`, `undo` / `redo` / `canUndo` / `canRedo`,
`getTablistSpace(tabsetId)` / `onTablistSpaceChange(tabsetId, listener)` (see
[Tablist space](#tablist-space)), and `resetLayout()` (reset to the original `defaultModel`, clearing undo history and
any persisted copy).

```tsx
const ref = useRef<DashfooHandle>(null);
<DashfooLayout defaultModel={model} ref={ref} ... />;
ref.current?.undo();
ref.current?.resetLayout();
```

### Controlled vs. uncontrolled

**Uncontrolled** (`defaultModel`): the internal store owns the document
and gives you undo/redo. `onModelChange` still fires on every change if you want
to observe or persist.

```tsx
<DashfooLayout defaultModel={model} components={registry} />
```

**Controlled** (`model`): your prop is the source of truth. Every interaction
routes through `onModelChange` with the reduced next model; you store it and pass
it back.

```tsx
const [model, setModel] = useState(initialModel);

<DashfooLayout model={model} onModelChange={setModel} components={registry} />;
```

The model is normalized at the boundary on the way in (selection clamped, no
empty tabsets, `maximizedTabsetId` pointed at a live node), so a hand-written
model gets the same invariants the reducer guarantees.

### Resolving tab content: registry or factory

`factory` wins when both are set. Without `factory`, a tab whose `component`
key has no registered component renders nothing and warns once per key, whether
or not `components` was passed:
`` [dashfoo] no component registered for "<key>"; pass it in `components` or render tabs with `factory` ``.

```tsx
// Registry: keyed lookup, the common case.
<DashfooLayout components={{ editor: Editor, terminal: Terminal }} ... />

// Factory: full control, e.g. switch on node fields or wrap in a boundary.
<DashfooLayout factory={(tab) => <Pane id={tab.id}>{tab.name}</Pane>} ... />
```

### `Panel`: common panel chrome

`Panel` is an optional compound helper for common panel chrome: compose a root,
header, title/icon/badge slots, and body around your content. It's headless: it
emits `data-dashfoo="panel*"` attributes and the theme styles them.

```tsx
import { Panel } from "@dashfoo/react";

const ChartPanel = ({ node }: { node: TabNode }) => (
  <Panel.Root>
    <Panel.Header>
      <Panel.Icon>
        <MyIcon />
      </Panel.Icon>
      <Panel.Title>{node.name}</Panel.Title>
      <Panel.Badge>Live</Panel.Badge>
    </Panel.Header>
    <Panel.Body>{/* your content */}</Panel.Body>
  </Panel.Root>
);
```

| Part           | Element  | Description                                                    |
| -------------- | -------- | -------------------------------------------------------------- |
| `Panel.Root`   | `<div>`  | Panel shell.                                                   |
| `Panel.Header` | `<div>`  | Header row.                                                    |
| `Panel.Title`  | `<span>` | Header title.                                                  |
| `Panel.Icon`   | `<span>` | Optional leading icon slot; consumers choose the icon library. |
| `Panel.Badge`  | `<span>` | Optional trailing badge; accepts arbitrary children.           |
| `Panel.Body`   | `<div>`  | Scrollable body content.                                       |

## The chrome

The component renders interactive controls into the markup. Each is plain HTML
with the right role and ARIA wiring, ready for you to style.

- **Close**: a `[data-dashfoo="tab-close"]` button next to each tab label, shown when closing is enabled. Dispatches `deleteTab`.
- **Rename**: double-click a tab to swap its label for a `[data-dashfoo="tab-rename"]` input. Enter commits, Escape cancels, blur commits. A trimmed, changed value dispatches `renameTab`; focus returns to the tab afterward.
- **Maximize**: a `[data-dashfoo="tabset-maximize"]` toggle in the tabset toolbar. Dispatches `setMaximizedTabset`; one maximized tabset fills the frame and `aria-pressed` reflects state. Hidden for the only tabset in the layout.
- **Collapse**: a `[data-dashfoo="tabset-collapse"]` toggle on `collapsible` tabsets. Dispatches `setTabsetCollapsed`; the tabset shrinks to its strip, `aria-expanded` reflects state and `aria-controls` names its tab panel. Dragging a splitter past the tabset's minimum collapses it too, and clicking one of its tabs expands it. A collapsed tabset carries `data-collapsed`, set to the split's orientation (`"row"` or `"column"`). When a split is too small for its minimums, collapsible tabsets are collapsed to fit (`data-collapsed-to-fit`) without touching the model, and expand again once there is room.
- **Float**: a `[data-dashfoo="tabset-float"]` button in the tabset toolbar, shown when `floatable`. Floats the tabset into a movable, resizable overlay (`floatTabset`); the float's `[data-dashfoo="float-dock"]` control docks it back (`dockFloat`). See "Floating panels" below.
- **Tabs**: roving-tabindex keyboard model (WAI-ARIA APG): Arrow keys move and select (flipped in a right-to-left layout, so ArrowLeft moves to the next tab), Home/End jump to the ends, focus follows selection.
- **Drag-to-dock**: drag a tab, or a whole tabset by its grip or the empty space in its header, to restack it, split a tabset (when split-dock is on), or dock it at the layout's edge as a sidebar or bottom panel (`edgeDocking`). One `[data-dashfoo="dock-indicator"]` previews where it lands for the whole drag, gliding between targets and idling (`data-idle`, faded out) off them. Drops work in right-to-left layouts: a drop on the screen's left lands on the left.

### Per-node enable flags

The top-level chrome props are layout-wide gates. Individual nodes can opt out
through optional boolean fields in the model (a flag defaults to enabled unless
explicitly `false`). A control shows only when the `editable` umbrella, the
chrome prop, the model global, and the node's flag all allow it (`maximizable`
ignores `editable`; maximize is view state, not a structural edit).

| Field               | On node | Disables                                            |
| ------------------- | ------- | --------------------------------------------------- |
| `enableClose`       | tab     | the close control for that tab                      |
| `enableClose`       | tabset  | closing for every tab in the tabset                 |
| `enableRename`      | tab     | double-click rename for that tab                    |
| `enableDrag`        | tab     | dragging that tab, and its tabset as a whole        |
| `enableDrag`        | tabset  | dragging the tabset as a whole                      |
| `enableMaximize`    | tabset  | the maximize control for that tabset                |
| `collapsible`       | tabset  | opt-in (`true`): collapsing the tabset to its strip |
| `tabEnableDrag`     | global  | tree-wide default behind `tab.enableDrag`           |
| `enableSplitDock`   | global  | splitting a tabset on drop (drops stack instead)    |
| `enableSplitResize` | global  | dragging the splitters (gutters keep their size)    |

```ts
{ id: "logs", type: "tab", name: "Logs", component: "logs", enableClose: false }
```

### Sizing and resizing

Every size is declared on a model node, so it serializes, persists and
server-renders with the rest of the layout. The builders take a number
(pixels) or a CSS length string in `px`, `%`, `em`, `rem`, `vh` or `vw`.

```ts
row([
  tabset([tab("files", "Files")], { size: 240, min: 160, max: 420, collapsible: true }),
  tabset([tab("editor", "Editor")]),
  tabset([tab("inspector", "Inspector")], { size: "18rem", enableResize: false }),
]);
```

| Attribute           | On          | Meaning                                                                                                        |
| ------------------- | ----------- | -------------------------------------------------------------------------------------------------------------- |
| `weight`            | row, tabset | Share of the space left after sized siblings. Default `1`.                                                     |
| `size`              | row, tabset | A definite length the node keeps when its split resizes. A `%` is a share of the split.                        |
| `min` / `max`       | row, tabset | Constraints. A tabset with no `min` uses `global.tabSetMinSize`, or `320px` when that is omitted.              |
| `collapsible`       | tabset      | May collapse: by its button, by `Enter` on the splitter after it, or by dragging past `min`.                   |
| `collapsedSize`     | tabset      | Its size while collapsed. Without one it shrinks to its tab strip.                                             |
| `collapseThreshold` | tabset      | How far past `min` a drag goes before it collapses. Default: half way to the collapsed size.                   |
| `enableResize`      | row, tabset | `false` locks the node: no splitter resizes it, and a splitter with only locked nodes on one side is disabled. |

A node with a `px`, `em` or `rem` size keeps its pixels when the window
resizes and its weighted siblings take the change. A weight, or a `%` size,
keeps its share. A split made only of sized nodes lets the last one fill the
rest. Pixel minimums a split is too small for yield in proportion rather than
overflow.

The split is laid out by CSS from those attributes, so the sizes are already in
the server-rendered HTML and nothing shifts on hydration. Dragging a splitter
writes to the panes directly, once per animation frame, with no React render;
the model changes once, on release, as one `adjustSplit` carrying the new
weights, the definite sizes and every collapse or expand the drag crossed,
which is also one undo step. The split lands exactly where it was released.

Splitters are WAI-ARIA window splitters (`role="separator"`, focusable). Each
is named after the pane before it ("Resize Files") and reports that pane's
share of the split in `aria-valuenow`, with the reachable limits in
`aria-valuemin` / `aria-valuemax`. The server renders an estimate from the
weights; the focused splitter carries the measured values.

| Input                         | Effect                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drag                          | Resizes, pushing through panes at their limits. The model changes on release.                                                                                                    |
| Drag where two splitters meet | Resizes both splits.                                                                                                                                                             |
| Double click                  | Shares the space of the two panes beside it evenly. Only those two move, and it does nothing beside a collapsed or locked pane.                                                  |
| Arrow keys                    | Move the boundary 5% of the split per press (left/right or up/down, by orientation). A collapsible pane at its minimum collapses, and a collapsed one opens, on the first press. |
| `F6` / `Shift+F6`             | Move focus to the next or previous splitter of the same split.                                                                                                                   |
| `Home` / `End`                | Take the boundary as far as the panes allow. A collapsible pane collapses at the limit.                                                                                          |
| `Enter`                       | Collapses or expands the pane before the splitter, the one `aria-controls` names, when it is collapsible.                                                                        |

Horizontal splits follow the writing direction, so right-to-left layouts resize
the way they read. A drag always ends with what its last frame showed: a
`pointercancel` or a release the page never saw commits that layout instead of
reverting it.

Two props shape the gesture:

| Prop            | Type                                | Default   | Description                                                                                                       |
| --------------- | ----------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| `resizePreview` | `"panes" \| "splitter"`             | `"panes"` | `"splitter"` moves only the splitter while it is dragged and resizes the panes on release, for expensive content. |
| `onResize`      | `(event: SplitResizeEvent) => void` | none      | Called on every frame of a drag with `{ rowId, boundary, sizes, collapsed }`, sizes in layout pixels.             |

`onModelChange` is the committed counterpart of `onResize`. Imperatively,
`ref.current.resize(nodeId, "30%")` gives a node a definite size, and
`dispatch({ type: "adjustSplit", rowId, children: [{ weight, size?, collapsed? }] })` sets a whole split.

The splitter's hit area is `--dashfoo-splitter-hit` wide and centred on it:
`10px` by default and `20px` under `@media (pointer: coarse)`. Set the variable
on `[data-dashfoo="splitter"]` to change it. While a split is being resized its
row carries `data-dashfoo-resizing`.

## External drag sources

Tabs normally move within a layout. To drag new content in from outside it (a
widget list, a palette, a marketplace), wrap both sides in `DashfooDragProvider`
and register each source with `useExternalTabSource`. Dropping a source on the
layout inserts the tab it creates (stacking on a strip or body, splitting on an
edge), exactly like an internal tab drop. A drop outside any tabset is a no-op.

```tsx
import { createTabId, tab } from "@dashfoo/core";
import { DashfooDragProvider, DashfooLayout, useExternalTabSource } from "@dashfoo/react";

const WidgetCard = ({ component, name }: { component: string; name: string }) => {
  const { ref } = useExternalTabSource({
    createTab: () => tab(component, name, { id: createTabId() }),
    label: name,
  });
  return <div ref={ref}>{name}</div>;
};

const App = () => (
  <DashfooDragProvider>
    <WidgetCard component="metrics" name="Metrics" />
    <DashfooLayout defaultModel={model} components={registry} />
  </DashfooDragProvider>
);
```

`createTab` runs at drag start and must return a fresh `TabNode` with a unique
id per call (`createNodeId` / `createTabId` from `@dashfoo/core` mint one). The
returned node is validated against the model schema; an invalid tab warns and
cancels the drag. `DashfooDragProvider` is optional everywhere else: every
`Layout.Root` mounts a drag root, and a root inside another reuses the outer
one. A source with no root above it warns once and cannot be dragged. Pointer
drag is the only drag input, so
offer a click-to-add path (e.g. `ref.addTab(...)`) alongside the drag for
keyboard access.

`useExternalTabSource` options:

| Option      | Type            | Default    | Description                                |
| ----------- | --------------- | ---------- | ------------------------------------------ |
| `createTab` | `() => TabNode` | (required) | Builds the tab to insert; called per drag. |
| `label`     | `string`        | `""`       | The drag preview chip text.                |
| `disabled`  | `boolean`       | `false`    | Unregisters the source while true.         |

## Responsive layouts

Panels are weight-based, so the tree already scales with its container. To
_restructure_ on small screens, give `DashfooLayout` a `responsive` prop:

```tsx
<DashfooLayout defaultModel={model} factory={renderPanel} responsive={{ maxWidth: 720 }} />
```

At or below `maxWidth` (measured on the layout's own container, not the viewport),
the layout renders as a single stacked column and **locks docking and split resizing** (tab/tabset drag, split resize), leaving tap-to-switch. Tabs remain selectable, closable and renamable; existing float controls remain available.

The stacked view is a **derived projection**: the projection does not replace the model in the store, and the row hierarchy stays mounted and widening past `maxWidth` restores
the desktop arrangement exactly. Undo history, persistence, selection, and
mounted panels all survive the breakpoint cross. The theme grows tab hit targets
to 44px under `@media (pointer: coarse)` so tap-to-switch stays usable.

The prop runs on `useResponsiveLayout`, which hand-built layouts (the `Layout.*`
primitives) call directly to get the same projection and the same lock:

```tsx
const store = useDashfooStore({ defaultModel });
const responsive = useResponsiveLayout(store.model, { maxWidth: 720 });

<Layout.Root
  {...responsive.locks}
  dispatch={store.dispatch}
  model={responsive.model}
  renderers={{ tab: renderTab }}
  rootRef={responsive.rootRef}
>
  <Layout.DragLayer>
    <Layout.Rows node={responsive.model.layout} />
  </Layout.DragLayer>
</Layout.Root>;
```

`useResponsiveLayout(model, options)` takes `{ maxWidth, orientation? }` (or
`undefined` to never compact) and returns `{ isCompact, locks, model, rootRef }`.
Put `rootRef` on `Layout.Root` so it measures the layout's own container.
`locks` is `{}` when wide and `{ maximizable: false, restructurable: false }`
when compact, which switches off tab and tabset drag, split resizing, floating
and maximize. Spread it after any capability props you set on `Layout.Root`
(`floatable`, `maximizable`, …), so compact mode overrides them.
Dispatch still targets the canonical store.

## Floating panels

Pass `floatable` to let a panel float out into a movable, resizable overlay,
FlexLayout style:

```tsx
<DashfooLayout defaultModel={model} factory={renderPanel} floatable />
```

Each tabset toolbar gains a `[data-dashfoo="tabset-float"]` control that floats the
whole tabset into an overlay (dispatching `floatTabset`). Drag its
`[data-dashfoo="float-titlebar"]` to move it anywhere on the page, the edge/corner
handles to resize, the `[data-dashfoo="float-minimize"]` control to collapse it to a
chip, and the `[data-dashfoo="float-dock"]` "Dock back" control to return it
(`dockFloat`). Floating panels are first-class model nodes (`Dashfoo.floats` in
`@dashfoo/core`), so they serialize and round-trip like docked panels.

How it works:

- **Same React tree, full drag-dock.** A float renders through the normal
  `Layout.Rows` in the same tree, sharing one drag manager with the docked layout,
  so app context (a theme provider, a query client), event handling, your
  stylesheet, and **dragging tabs into and out of a float** all just work. The
  overlay is `pointer-events: none`, so empty space stays click-through to the
  docked layout underneath.
- **Drag anywhere + resize commit one step.** The overlay is viewport-fixed, so a
  float drags across the whole page. Drag and resize update the DOM imperatively and
  dispatch a single `moveFloat` on release, so a drag is one undo step.
- **Named, renamable title.** Each float carries its own name ("Panel", "Panel 1",
  …), shown as the window title, never the active tab's. Double-click the title to
  rename it (`renameFloat`).
- **Minimize.** The minimize control collapses a float to a chip
  (`setFloatMinimized`); tapping the chip restores it to its saved rect.
- **Dock back as a panel.** "Dock back" returns the float as its own panel (all its
  tabs, grouped) instead of flattening them into another tabset.
- **Dock by dragging.** A float's tabsets keep their grips: drag one onto any
  tabset (the main layout, another float, or a layout in the same `dragGroup`)
  to dock it there. A float holding a single tab has no grip: its title bar,
  the tab and the empty space in its strip already move it.
- **Bring to front.** Clicking anywhere in a float (body, a tab, or chrome)
  raises it above the others.
- **Honors `editable`.** Under `editable={false}` a float is static: its content
  stays selectable and it still raises to the front, but move, resize, rename,
  minimize, and dock-back are switched off (no `moveFloat` / `renameFloat` /
  `setFloatMinimized` / `dockFloat`).

Hand-built layouts opt in by wrapping the tree's content with `Layout.FloatLayer`
(passing `floats`) and adding `Tabset.FloatButton`. `Tabset.FloatButton`
hides itself (and warns) if no `Layout.FloatLayer` is present.

## Multiple windows

```tsx
<DashfooLayout dragGroup="desk" defaultModel={main} factory={renderPanel} onTearOff={openPopup} />
```

- **Tear-off.** Releasing a tab or tabset outside the window calls `onTearOff`
  with `{ kind, nodeId, model, point, size }`: `model` holds just that node
  (built with `standaloneModel` from `@dashfoo/core`), `point` is the release
  point in screen pixels and `size` the source tabset's size. Return `true` to
  remove it with a `tearOff` action. The drag preview carries `data-tear-off`
  while a release would tear off.
- **Drag groups.** Layouts sharing a `dragGroup` exchange tabs and tabsets: the
  receiver records `transferIn`, the source `transferOut`. Tab ids must be unique
  within the group; a target that already has one refuses the drop. Layouts
  portaled into popup windows join as they are; layouts in other browser tabs of
  the same origin join over the browser's drag and drop, confirmed through a
  `BroadcastChannel`. `dragGroupScope="app"` keeps a layout's drags in its copy
  of the app. Mouse drags in a grouped layout use the browser's drag and drop;
  touch and pen keep the pointer drag.
- **Empty layouts.** A layout whose last tabset left renders a
  `[data-dashfoo="layout-empty"]` drop target, so it can take tabs back.
- **Own window.** Panel sizes in `vh`/`vw`/`em`, float placement, drop hit
  testing and the overflow menu all read the window the layout renders in.

## Persistence

The `persist` prop saves an uncontrolled layout and restores it on load. It loads
once (validated through `@dashfoo/core`'s serialize, falling back to
`defaultModel` on a miss or corrupt value) and debounce-saves every change. A
`ref` exposes `resetLayout()` to clear the saved copy and return to the default.

```tsx
import type { DashfooHandle } from "@dashfoo/react";
import { DashfooLayout } from "@dashfoo/react";
import { useRef } from "react";

const Layout = () => {
  const ref = useRef<DashfooHandle>(null);

  return (
    <>
      <DashfooLayout defaultModel={model} persist="my-app:layout" ref={ref} components={registry} />
      <button type="button" onClick={() => ref.current?.resetLayout()}>
        Reset layout
      </button>
    </>
  );
};
```

`persist` accepts a bare localStorage key or `{ key, storage?, debounceMs?, mapTab? }` for
a custom store (sessionStorage, in-memory, your own). A pending save flushes on
unmount and on page hide (reload, tab close, navigation, the page going to the
background), so the last change is never lost, even inside the debounce window.
The props type only accepts `persist` alongside `defaultModel`; in controlled mode, save the model yourself
in `onModelChange`.

The prop is `useDashfooStore`'s `persist` option, so a hand-built layout gets the
same load, silent restore, debounced save and `reset()` from the hook alone. See the
[persistence guide](https://docs.dashfoo.com/persistence) for the storage seam,
validation pipeline, and SSR notes.

### Options

The full form of `persist` (`{ key, storage?, debounceMs?, mapTab? }`):

| Option       | Type             | Default               | Description                                       |
| ------------ | ---------------- | --------------------- | ------------------------------------------------- |
| `key`        | `string`         | (required)            | Storage key. A bare `persist="key"` is shorthand. |
| `storage`    | `StorageAdapter` | `localStorageAdapter` | Where to read and write.                          |
| `debounceMs` | `number`         | `300`                 | Save debounce window.                             |
| `mapTab`     | `MapTab`         | (none)                | Upgrade or drop each restored tab; see below.     |

A stored layout goes through `restoreModel` from `@dashfoo/core`: anything that
is not a dashfoo model is warned about, removed, and `defaultModel` stays.
`mapTab` receives every saved tab and returns the app's current version of it,
or `null` to drop it, so a layout saved by an older release of your app still
restores after a component is renamed or removed:

```tsx
persist={{
  key: "dashfoo:my-app",
  mapTab: (tab) =>
    tab.component === "legacy-chart"
      ? { ...tab, component: "chart" }
      : tab.component in components
        ? tab
        : null,
}}
```

### Storage adapters

`StorageAdapter` is a `localStorage`-shaped backend, so a layout can persist to
the browser, an in-memory map, or a custom store.

```ts
type StorageAdapter = {
  getItem: (key: string) => string | null;
  removeItem: (key: string) => void;
  setItem: (key: string, value: string) => void;
};
```

Two adapters ship with the package:

- `localStorageAdapter`: `window.localStorage`, unwrapped. It throws wherever `localStorage` throws (private mode, quota exceeded); the persistence loop catches every adapter error and warns, so a failed read falls back to `defaultModel` and a failed write leaves the layout working. Storage is only touched after mount, so server renders never reach it. This is the default.
- `memoryStorageAdapter()`: a fresh in-memory `Map`, returned by a factory call. Good for tests and SSR previews.

```tsx
import { memoryStorageAdapter } from "@dashfoo/react";

const storage = useMemo(() => memoryStorageAdapter(), []);

<DashfooLayout defaultModel={model} persist={{ key: "preview", storage }} />;
```

## `data-dashfoo` attribute reference

Every styleable element carries a `data-dashfoo` attribute. Selectors are stable;
target them in your stylesheet. The required `@dashfoo/react/styles.css` owns
structure and consumes runtime geometry through CSS custom properties.

| `data-dashfoo` value | Element    | Notes                                                                                                                                                                                                                               |
| -------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout`             | root `div` | The outer container. `display: flex` over the full parent.                                                                                                                                                                          |
| `row`                | `div`      | A split. `data-orientation` is the node's; `data-dashfoo-resizing` while one of its splitters is in use.                                                                                                                            |
| `pane`               | `div`      | One child of a split, holding a tabset or a nested row. Carries `data-node-id`; `data-collapsed` while collapsed.                                                                                                                   |
| `layout-empty`       | `div`      | Fills a layout with no tabsets left and takes the drop that seeds its first one.                                                                                                                                                    |
| `splitter`           | `div`      | `role="separator"`, the resize handle between two panes. `data-disabled` when it cannot resize; `data-dashfoo-crossing` while dragging two; `data-dashfoo-limit` (`left`, `right`, `up`, `down`) while the pointer is past a limit. |
| `tabset`             | `div`      | A tabbed region. Carries `data-tabset-id`, `data-dragging-source`, `data-tab-location`, `data-collapsed` and `data-collapsed-to-fit`.                                                                                               |
| `tabstrip`           | `div`      | The strip row: tablist plus a trailing toolbar slot.                                                                                                                                                                                |
| `tablist`            | `div`      | The scrolling viewport around the tabs. An inner `span` carries `role="tablist"` and owns the tabs through `aria-owns`.                                                                                                             |
| `tab-item`           | `span`     | Wraps one tab's button and its close button. `data-dragging` while dragged.                                                                                                                                                         |
| `tab`                | `button`   | `role="tab"`. Carries `aria-selected` and `data-tab-id`.                                                                                                                                                                            |
| `tab-close`          | `button`   | Per-tab close. `aria-label="Close <name>"`.                                                                                                                                                                                         |
| `tab-rename`         | `input`    | Inline rename editor, shown during a rename.                                                                                                                                                                                        |
| `tabset-toolbar`     | `div`      | Trailing controls in the strip: overflow menu, grip, custom toolbar slot, pop-out, maximize.                                                                                                                                        |
| `tab-overflow-root`  | `div`      | Wraps the overflow trigger and its menu; rendered when tabs don't fit the strip.                                                                                                                                                    |
| `tab-overflow`       | `button`   | Overflow menu trigger. `aria-label="More tabs"`.                                                                                                                                                                                    |
| `tab-overflow-menu`  | `div`      | `role="menu"`, lists the hidden tabs while open.                                                                                                                                                                                    |
| `tab-overflow-item`  | `button`   | `role="menuitem"`, one hidden tab; selecting it activates the tab.                                                                                                                                                                  |
| `tabset-grip`        | `button`   | Drags the whole tabset. `aria-label="Move tabset"`; shown when the tabset can be dragged whole, is not maximized and is not a float's only tab.                                                                                     |
| `tabset-float`       | `button`   | Floats the tabset into a movable overlay. `aria-label="Float panel"`; shown when `floatable` is on and not maximized.                                                                                                               |
| `tabset-maximize`    | `button`   | Maximize/restore toggle. `aria-pressed` reflects state.                                                                                                                                                                             |
| `tabcontent`         | `div`      | `role="tabpanel"`, the active tab's content (or empty when none).                                                                                                                                                                   |
| `float-overlay`      | `div`      | The `pointer-events: none` overlay covering the layout; holds the floats. Always rendered, so a new float opens in its coordinates.                                                                                                 |
| `float`              | `div`      | A floating panel's elevated frame. `display: flex; flex-direction: column`, positioned absolutely.                                                                                                                                  |
| `float-titlebar`     | `div`      | The float's drag handle / title bar (grip + title + dock control). `data-editable` while the layout is editable; `cursor: default` without it.                                                                                      |
| `float-grip`         | `span`     | Drag-affordance dots in the title bar (decorative, `aria-hidden`).                                                                                                                                                                  |
| `float-title`        | `span`     | The float's window title (its own name); double-click to rename. `aria-hidden` grip precedes it.                                                                                                                                    |
| `float-rename`       | `input`    | The inline title editor, shown while renaming. `aria-label="Rename <name>"`.                                                                                                                                                        |
| `float-minimize`     | `button`   | Collapses the float to a chip. `aria-label="Minimize panel"`.                                                                                                                                                                       |
| `float-dock`         | `button`   | Docks the panel back into the main layout. `aria-label="Dock panel back into the main layout"`.                                                                                                                                     |
| `float-body`         | `div`      | The float's content area; holds the panel's layout.                                                                                                                                                                                 |
| `float-resize`       | `div`      | An edge/corner resize handle (eight in total); `data-edge` is the direction.                                                                                                                                                        |
| `float-chip`         | `button`   | A minimized float: a rounded chip you click (or drag) to restore. Clamped on screen by `--dashfoo-chip-width` / `--dashfoo-chip-height`.                                                                                            |
| `float-chip-label`   | `span`     | The chip's panel title.                                                                                                                                                                                                             |
| `dock-indicator`     | `div`      | The drop preview: insertion line, zone or edge pane. One per drag; `data-idle` off any target. `pointer-events: none`.                                                                                                              |
| `drag-preview`       | `div`      | The chip that follows the pointer during a drag, showing the dragged label. `pointer-events: none`; `data-tear-off` outside the window.                                                                                             |
| `icon`               | `svg`      | The built-in close, grip, maximize, float, minimize, dock and overflow icons. `aria-hidden`, `pointer-events: none`.                                                                                                                |

The `splitter` carries an `aria-orientation` of `vertical` (between side-by-side
panes) or `horizontal` (between stacked ones). `styles.css` gives it no size, so
size the handle off `[data-dashfoo="splitter"][aria-orientation="..."]` or the
gutter collapses. It does set the resize cursor and the hit area.

### Minimized chip size

`styles.css` does not size `[data-dashfoo="float-chip"]`. It only clamps the
chip's position so a chip of `--dashfoo-chip-width` × `--dashfoo-chip-height`
stays on screen, falling back to `168px` × `34px` when the vars are unset.
`@dashfoo/theme` sets them to `11rem` and `2.25rem` and sizes the chip from
them (`max-width` and `height`). A custom skin that sizes the chip should set
the same two vars on it, so the clamp matches the real size.

### Dock indicator CSS variables

The `[data-dashfoo="dock-indicator"]` overlay reads its geometry from CSS custom
properties the library sets on it (`--dashfoo-dock-left`, `--dashfoo-dock-top`,
`--dashfoo-dock-width`, `--dashfoo-dock-height`), and every visual property
reads from a CSS variable with a neutral fallback. Override the visual ones to
theme the drag preview without touching layout. `styles.css` gives the
indicator `z-index: auto` (beneath floats), `2` with `data-floating` when the
target is inside a float, and `opacity: 0` with `data-idle`.

| Variable                      | Used for                | Fallback                                                     |
| ----------------------------- | ----------------------- | ------------------------------------------------------------ |
| `--dashfoo-dock-fill`         | indicator fill          | `oklch(0.556 0 0 / 0.18)`                                    |
| `--dashfoo-dock-border`       | indicator border color  | `oklch(0.708 0 0 / 0.75)`                                    |
| `--dashfoo-dock-border-width` | indicator border width  | `1px`                                                        |
| `--dashfoo-dock-radius`       | indicator corner radius | `6px`                                                        |
| `--dashfoo-dock-line-radius`  | insertion-line radius   | `2px`                                                        |
| `--dashfoo-dock-transition`   | indicator move and fade | `left 60ms, top 60ms, width 60ms, height 60ms, opacity 60ms` |

Set `--dashfoo-dock-transition: none` to disable the indicator animation.

```css
:root {
  --dashfoo-dock-fill: rgba(255, 255, 255, 0.1);
  --dashfoo-dock-border: rgba(255, 255, 255, 0.4);
}
```

## Hooks and the store

`useDashfooStore` is what `DashfooLayout` uses internally. Reach for it when you
need the store's controls (undo/redo, raw dispatch, persistence) outside the
default chrome.

```ts
const store = useDashfooStore({ defaultModel, persist: "my-app:layout" });
// store: { model, dispatch, undo, redo, canUndo, canRedo, setModel, reset }
```

It holds the undo/redo `History` from `@dashfoo/core`, normalizes the incoming
model, and owns persistence when given `persist`. Uncontrolled mode gives full
history; controlled mode routes changes through `onModelChange` and ignores
`persist`. `reset()` clears the saved copy and restores `defaultModel`.

Three selector hooks read the scoped stores the primitives coordinate through.
Each takes a selector and re-renders only when the selected slice changes:

```ts
const dispatch = useLayout((state) => state.dispatch); // layout-wide config + dispatch; throws outside <DashfooLayout>/<Layout.Root>
const node = useTabset((state) => state.node); // per-tabset state; throws outside <Tabset.Root>
const { closable, index, tab } = useTab(); // which tab a part belongs to and what it allows; throws outside <Tabset.Tab>
```

`useTab()` returns `{ closable, draggable, index, renamable, tab }`. The three
flags combine the layout, the tabset and the tab's own `enableClose` /
`enableDrag` / `enableRename`. Custom parts should read them rather than the
tabset store's `tabsClosable` / `tabsRenamable`, which are only the layout and
tabset half.

`useDragSubject()` returns the live drag subject (`{ kind, id, documentId }` for a tab or
tabset being dragged) or `null` (including outside any layout or provider) for
drag-aware styling in custom parts. `documentId` is the owning `Layout.Root`'s
stable identity, also available through `useLayout((state) => state.documentId)`.
When sharing a provider across layouts, match it before styling a local node.
Internal drags stay within that document, including its float layers; external
factories can insert into any layout that permits docking. Tab, panel, and resize registrations also use
the document namespace, keeping accessibility relationships and resizing local.

`useDropIntent()` returns the live drop intent (`{ targetId, location, index? }`,
where the drag would land if dropped right now) or `null` when nothing is
dragging or the pointer is over no valid target (empty space, a non-editable
layout, a structurally locked layout, a foreign internal drag, or a no-op drop the library suppresses). Together with
`dockZonePolygons` from `@dashfoo/core` it supports consumer-rendered drop
indicators and drop-zone visualizations alongside the built-in indicator. Both
hooks work anywhere under a layout; under a `DashfooDragProvider` they work
anywhere under the provider (the provider hosts the drag root, so widget lists
and overlays outside the layout observe the same drag).

`useDropIndicator()` returns what the built-in dock indicator draws
(`{ kind: "edge" | "insertion" | "zone"; rect }` in viewport pixels), taken from the same
measurement as the intent, or `null`. Use it to draw your own indicator.

`measureTabset(id, element)` returns the `MeasuredTabset` the library resolves
drops against: the tabset's rect and writing direction, plus its own strip's
rect and tab items when it has a strip. Pass it to `resolveDropIntent` or `dropIndicator` from
`@dashfoo/core` to build a zone map for every tabset. Tabset roots carry
`data-tabset-id`.

## Build your own layout

`DashfooLayout` is a thin assembly of exported primitives; you can compose the
same parts yourself when you need custom chrome. Two compound namespaces, same
pattern as `Panel`:

| Part                    | Element                                  | Role                                                                                                                                                           |
| ----------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Layout.Root`           | `div[data-dashfoo="layout"]`             | Creates the layout store and the drag root. Takes `model`, `dispatch`, `renderers`, and `LayoutOptions`.                                                       |
| `Layout.DragLayer`      | none (overlays)                          | Opts the tree into the enclosing `Layout.Root`'s drag root. Omit it and everything else still works, just without dragging.                                    |
| `Layout.Rows`           | the split tree                           | Renders a `RowNode` recursively, or only the maximized tabset while one in it is maximized. `renderTabset` swaps in a custom tabset composition at every leaf. |
| `Layout.Tabset`         | the stock `Tabset.*` composition         | The stock tabset composition, for leaves that don't need custom chrome.                                                                                        |
| `Layout.FloatLayer`     | overlay                                  | Wrap the tree's content to enable floating panels; renders `model.floats` as draggable overlays. Takes `floats`.                                               |
| `Tabset.Root`           | `div[data-dashfoo="tabset"]`             | Per-tabset store, drop registration, overflow measurement, focus restore after close; sets `data-tabset-id`.                                                   |
| `Tabset.TabStrip`       | `div[data-dashfoo="tabstrip"]`           | The strip row (drag hit-testing targets this attribute).                                                                                                       |
| `Tabset.Tablist`        | `div[data-dashfoo="tablist"]`            | The scrolling viewport holding the `role="tablist"` marker that owns the triggers.                                                                             |
| `Tabset.Tab`            | `span[data-dashfoo="tab-item"]`          | Per-tab wrapper carrying `data-tab-id`; provides identity to the parts inside. Drop slots are measured on these items.                                         |
| `Tabset.Trigger`        | `button[data-dashfoo="tab"]`             | The tab button: arrow/Home/End navigation, select on click, rename on double-click, draggable. Children override the label.                                    |
| `Tabset.RenameInput`    | `input[data-dashfoo="tab-rename"]`       | Inline rename editor; renders only while its tab is being renamed.                                                                                             |
| `Tabset.CloseButton`    | `button[data-dashfoo="tab-close"]`       | Closes the tab with focus restore; hides when the tab isn't closable.                                                                                          |
| `Tabset.Content`        | `div[data-dashfoo="tabcontent"]`         | The `role="tabpanel"` pane(s); honors `keepMounted` (including `"activity"`). Children render-prop overrides `renderers.tab`.                                  |
| `Tabset.Toolbar`        | `div[data-dashfoo="tabset-toolbar"]`     | Trailing toolbar container.                                                                                                                                    |
| `Tabset.OverflowMenu`   | menu button                              | Lists clipped tabs; hides when nothing overflows.                                                                                                              |
| `Tabset.Grip`           | `button[data-dashfoo="tabset-grip"]`     | Drag handle for the whole tabset; hides when tabset dragging is off.                                                                                           |
| `Tabset.CollapseButton` | `button[data-dashfoo="tabset-collapse"]` | Collapse/expand toggle with `aria-expanded` and `aria-controls`; hides unless the tabset is `collapsible` and the action is available.                         |
| `Tabset.MaximizeButton` | `button[data-dashfoo="tabset-maximize"]` | Maximize/restore toggle; hides when maximize is off or the tabset is the only one.                                                                             |
| `Tabset.FloatButton`    | `button[data-dashfoo="tabset-float"]`    | Floats the tabset into a movable overlay; hides when `floatable` is off or the tabset is maximized.                                                            |

Parts forward native props such as `className` and handlers. `Layout.Root`
accepts `className` for styling and reserves geometry for CSS custom properties;
the structural attributes (`role`, ids, `data-dashfoo`) are applied after the
spread because drag hit-testing and overflow measurement query them.

```tsx
import { Layout, Tabset, useDashfooStore, useTab } from "@dashfoo/react";

const MyTabset = ({ node }: { node: TabsetNode }) => (
  <Tabset.Root node={node}>
    <Tabset.TabStrip>
      <Tabset.Tablist>
        {node.children.map((tab) => (
          <Tabset.Tab key={tab.id} tab={tab}>
            <Tabset.Trigger>
              <MyLabel /> {/* reads useTab()/useTabset() */}
            </Tabset.Trigger>
            <Tabset.RenameInput />
            <Tabset.CloseButton />
          </Tabset.Tab>
        ))}
      </Tabset.Tablist>
      <Tabset.Toolbar>
        <Tabset.OverflowMenu />
        <Tabset.MaximizeButton />
        <Tabset.Grip />
      </Tabset.Toolbar>
    </Tabset.TabStrip>
    <Tabset.Content />
  </Tabset.Root>
);

const MyLayout = () => {
  const store = useDashfooStore({ defaultModel });
  return (
    <Layout.Root dispatch={store.dispatch} model={store.model} renderers={{ tab: renderTab }}>
      <Layout.DragLayer>
        <Layout.Rows node={store.model.layout} renderTabset={(node) => <MyTabset node={node} />} />
      </Layout.DragLayer>
    </Layout.Root>
  );
};
```

Maximize needs no branch in a hand-built layout: while a tabset in its tree is
maximized, `Layout.Rows` renders only that tabset, through `renderTabset` when
you pass one. The demo's "Raw primitives" page (`apps/demo-vite/src/pages/raw.tsx`) is
a complete working reference.

Misuse is never silent: parts outside their provider throw, and soft mistakes
(two `Tablist`s, a `Tab` whose node isn't in the tabset, renaming without a
`RenameInput`) warn with `[dashfoo]` and degrade gracefully.

## Exports

From the package root:

```ts
// Component + types
DashfooLayout;
type DashfooLayoutProps;
type DashfooLayoutCommonProps; // the props shared by the controlled and uncontrolled forms
type DashfooHandle; // the imperative ref handle (undo/redo, addTab, resetLayout, …)
type TabComponent;

// Panel helper
Panel;
type PanelBadgeProps;
type PanelBodyProps;
type PanelHeaderProps;
type PanelIconProps;
type PanelRootProps;
type PanelTitleProps;

// Layout primitives (build your own layout)
Layout; // Layout.Root / Layout.DragLayer / Layout.Rows / Layout.Tabset / Layout.FloatLayer
type LayoutOptions; // the capability props, keepMounted and snap, shared with DashfooLayout
type LayoutRootProps;
type LayoutRenderers;
type LayoutDragLayerProps;
type LayoutFloatLayerProps;
type LayoutRowsProps;
type LayoutTabsetProps;
type SplitResizeEvent; // { rowId, boundary, sizes, collapsed }: what `onResize` receives
type ResizePreview; // "panes" | "splitter"

// Tabset primitives
Tabset; // Tabset.Root / .TabStrip / .Tablist / .Tab / .Trigger / .RenameInput / .CloseButton / .Content / .Toolbar / .OverflowMenu / .Grip / .CollapseButton / .MaximizeButton / .FloatButton
type TabsetRootProps; // …and a Props type per part

// Store + selector hooks
useDashfooStore;
type DashfooStore;
type UseDashfooStoreOptions;
useLayout; // select from the layout store (throws outside Layout.Root/DashfooLayout)
type LayoutState;
useTabset; // select from the enclosing tabset store (throws outside Tabset.Root)
type TabsetState;
useTab; // { closable, draggable, index, renamable, tab } (throws outside Tabset.Tab)
type TabContextValue;
useDragSubject; // the live drag subject, or null
useDropIntent; // where the drag would land if dropped right now, or null
useDropIndicator; // the insertion line or split zone the built-in indicator draws, or null
measureTabset; // the MeasuredTabset drops are resolved against

// Multiple windows
type TearOffRequest; // { kind, nodeId, model, point, size }
type TearOffHandler; // (request) => boolean
type DragGroupScope; // "origin" | "app"

// External drag sources
DashfooDragProvider; // a drag root shared by layouts and outside sources (Layout.Root mounts one otherwise)
useExternalTabSource;
type ExternalTabSourceOptions;

// Persistence (the `persist` option of useDashfooStore and DashfooLayout)
localStorageAdapter;
memoryStorageAdapter;
type StorageAdapter;
type PersistInput; // string | { key, storage?, debounceMs?, mapTab? }

// Tablist space (Layout.Root's `tablistSpace` prop)
createTablistSpace;
type TablistSpace; // { get, set, subscribe } per tabset id
type TablistSpaceListener;

// Responsive
useResponsiveLayout; // compact projection + lock for DashfooLayout and hand-built layouts
type ResponsiveLayout; // what useResponsiveLayout returns
type ResponsiveOptions; // { maxWidth, orientation? }
```

The document type `Dashfoo`, node types (`TabNode`, `TabsetNode`, `RowNode`),
the `Action` union, the reducer, and the serialize helpers come
from `@dashfoo/core`.

## License

MIT

### Closable tab semantics and refs

`data-dashfoo="tablist"` identifies the scrolling viewport. Inside it, a
semantic `role="tablist"` owns the tab triggers by id using `aria-owns`.
Close buttons and inline rename inputs are siblings in the accessibility tree,
so they remain independently accessible without becoming invalid tablist children.
Keep `Tabset.Trigger` inside `Tabset.Tab` and use the parts together; avoid
styling the internal semantic marker. Native compound parts forward refs on
React 18.3 and React 19. Docking itself remains pointer-only.

On a focused tab, the arrow keys, `Home` and `End` move the selection, and
`Delete` closes the tab when it is closable.

The compact projection retains nested row identities so mounted widget state survives ordinary breakpoint changes. Entering compact mode from a maximized view, moving a tab between tabsets, or supplying a different tree can remount content; keep durable application state outside panel components.

`Tabset.Content` forwards its ref to the active panel, including when inactive panels are retained with `keepMounted`.

### Tablist space

Every tabset measures the space its tabs leave free in the tab strip, after the
toolbar and any other strip parts take theirs, in layout pixels: positive while
there is room, negative once the tabs overflow, and still falling when the
tablist is squeezed to nothing and the rest of the strip overflows too. A
toolbar can use it to move its own items into a menu as the header runs out of
room. It is updated before paint whenever the tablist, its strip, a toolbar or
a tab resizes, and published four ways:

- `useTabset((state) => state.tablistSpace)` inside a tabset (`undefined` until measured, e.g. on the server).
- `--dashfoo-tablist-space` on the `data-dashfoo="tablist"` element, for CSS.
- `getTablistSpace(tabsetId)` on the `DashfooHandle`.
- `onTablistSpaceChange(tabsetId, listener)` on the handle, for UI outside the layout; it returns the unsubscribe.

A hand-built layout gets the same readers by creating one with
`createTablistSpace()` and passing it to `Layout.Root` as `tablistSpace`.

### Gutters, zoom and scale

The space between siblings in a row (the splitter plus any CSS `gap` on
`data-dashfoo="row"`) is measured and counted toward the minimum size of nested
rows, so a nested split never squeezes its tabsets below `tabSetMinSize`. Split
and float resizing follow the pointer under CSS `zoom` or a scale transform on
an ancestor: pointer movement is converted to layout pixels first.

Existing floats remain overlays in compact mode. Their displayed bounds fit the viewport without changing saved geometry; float controls remain available to minimize or dock them back.
