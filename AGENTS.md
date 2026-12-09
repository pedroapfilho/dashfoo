# AGENTS.md

Guidance for AI coding agents working in `dashfoo`. `CLAUDE.md` is a symlink to this file.

## Friction Log

- Log papercuts and friction (tooling, docs, APIs, tests, conventions) as you hit them with `npx frog log`.
- Do not add global, system, or internal friction.
- Run `npx frog list` first to see what is already known.

Entries live in `.agents/friction-log/`, one directory each. A GitHub Action reports them as issues and deletes the entry once the issue closes, so anything still in that directory is still outstanding.

## Standards

This repo follows the fleet's shared standards, checked by `standy` (`~/dev/standy`).

- Before editing, run `standy standards --for <paths>` for the rules that apply to the files you will touch.
- Before finishing, run `standy check --changed --fix-hints` and fix what fails. It only sees tracked files, so run `git add -N` on new files first.
- When a failure is unclear, `standy explain <rule>` prints what the rule asserts, why, and how to fix it.

## What this repo is

A **headless React docking-layout library** (tabs, tabsets, splits, drag-dock) — VS-Code-style dashboards. The layout is one serializable, zod-validated model; the engine ships structure (`data-dashfoo="..."` markup), not appearance. pnpm + turbo monorepo, Node ≥ 24, pnpm 11.

## Layout

- `packages/core` — framework-free engine: zod schemas, pure reducer (structuredClone + normalize), xstate v5 machines, tree/geometry/history/serialize. Published, ESM-only.
- `packages/react` — `@dashfoo/react`: DashfooLayout on dashfoo's own resize engine (`layout/split-*.ts`, ADR 0006) + @dnd-kit/dom (`^0.5.0`, pre-1.0 — bump deliberately, the drag adapter is the only touch point). Published, ESM-only, "use client".
- `packages/theme` — opt-in theme with prebuilt CSS and a Tailwind v4 source entry. Published through changesets.
- `packages/config-typescript` + `packages/config-vitest` — `@repo/*` internal presets (tsconfig + vitest), never published or renamed.
- `apps/demo-vite` — Vite + TanStack Router demo; Playwright e2e in `e2e/`.
- `apps/docs` — Next + fumadocs at `https://dashfoo.docs.localhost` (portless); `apps/docs/content/docs/*.mdx` is the canonical guide set. Package READMEs are the full API reference — update both when the API changes.
- `apps/landing` — Next 16 marketing site at `https://dashfoo.localhost` (portless).

## Verify

- `pnpm verify` — lint + typecheck + test + build via turbo. Run before every handoff.
- E2E: one-time `pnpm --filter demo-vite exec playwright install --with-deps chromium firefox webkit`, then `pnpm --filter demo-vite test:e2e` (Playwright boots its own Vite server on :5174).
- `pnpm format:check` (oxfmt) and `pnpm fallow:dead` — CI-enforced; pre-commit runs husky → lint-staged (oxlint + oxfmt).

## Conventions

- TypeScript strict; arrow functions; `const` over `let`; `type` over `interface`; no `as any` — zod/type guards over assertions.
- camelCase vars/fns, PascalCase types/components, kebab-case files, MACRO_CASE constants; event handlers prefixed `handle`.
- oxlint (`oxlint-config-awesomeness`) + oxfmt — no ESLint/Prettier.
- Exports grouped at end of file. A package's `src/index.ts` lists every export by name, never `export *`, so a helper one module exports for another does not become public API. Max 400 lines/file — split into focused submodules when exceeded.
- Comments explain WHY, never WHAT. No silent failures — warn via `console.warn("[dashfoo] …")` on degraded paths.
- Tab content never lives in the model — tabs carry a `component` registry key resolved at render.

## Breaking-change policy

Pre-adoption: there are no external users yet. Breaking API/schema changes are
allowed freely — no deprecation shims, no migration machinery, no legacy
re-exports. Just change it, update docs/READMEs/changesets, and move on.

## Publishable package contract

Every publishable package keeps the same shape:

- `exports: { ".": { types, default } }`, `files: ["dist"]` (the theme also ships its Tailwind source), `sideEffects: false`, `publishConfig.access: public`, MIT (`@dashfoo/core` adds `./internal`, the entry point `@dashfoo/react` builds on, with no semver promise; `@dashfoo/react` adds `./styles.css` and `sideEffects: ["*.css"]`; `@dashfoo/theme` adds `./dashfoo.css` + `./tailwind.css` + `./tokens.css` exports and `sideEffects: ["*.css"]`)
- tsdown build: ESM-only, bundled `.d.ts`, source maps, tree-shaking
- `prepack`/`prepare` run the build; `typecheck` is `tsc --noEmit` against `@repo/typescript-config/{library,react-library}.json` and covers test files
- Tests: vitest via `@repo/config-vitest/{node,react}` — node for the core engine, jsdom for the React layer

## Publishing

Changesets: every user-visible change adds a `.changeset/*.md`; `release.yml` (changesets/action) opens the Version Packages PR and publishes with npm provenance. `@repo/*` packages stay `private: true` at version `0.0.0`; `@dashfoo/theme` is versioned with the public packages.

## Gotchas

- `apps/landing/turbo.json` and `apps/docs/turbo.json` disable build artifact caching: Next.js file traces can reference pnpm hoisted paths that differ between restored Vercel dependency installs. Reusing those traces caused deployment packaging to fail with a missing `@shikijs/core` path. Dependency-package builds remain cached.
- @dnd-kit DragDropManager must be created in a `useState` initializer and destroyed in a `useInsertionEffect` cleanup (NOT `useEffect`) — StrictMode double-fires effect cleanups and a destroyed manager silently stops emitting drag events. See `packages/react/src/drag/drag-root.tsx`.
- The dnd-kit Feedback plugin runs in overlay mode only: the chip element is assigned to `Feedback.overlay` at mount (`DragPreviewOverlay` in `packages/react/src/drag/drag-preview.tsx`), before any drag — Feedback's render effect fires synchronously at drag start, so a placeholder clone or a promoted source tab means the assignment came too late.
- dnd-kit's CollisionObserver only computes collisions while `dragOperation.shape` is set, and the ONLY code in the library that sets it is the Feedback plugin — filtering Feedback out silently kills all droppable targeting (no indicator, no drops). Tabset droppables use dashfoo's occlusion-aware detector (`drag/topmost-collision.ts`); never a built-in geometric one, which would hit tabsets covered by floats.
- The splitter (`layout/row-splitter.tsx`) carries `aria-orientation` and gets no intrinsic size from `styles.css` — themes must set width/height or the gutter collapses.
- Pane sizes are CSS custom properties rendered from the model (`layout/pane-style.ts`). Custom properties inherit and panes nest, so `styles.css` resets each one to `initial` on `[data-dashfoo="pane"]`; a new pane property needs the same reset or a nested pane takes its ancestor's value.
- A splitter drag writes `flex-grow` and `flex-basis` straight onto the pane elements and never through React; React renders only the `--dashfoo-pane-*` custom properties. Keep them apart: a live value written to a property React also renders goes stale whenever the committed value equals the previous one. Do not move the live values to custom properties: those inherit, so each frame would restyle the pane's whole subtree (measured: five times the style time on heavy content).
- Drag is pointer-only by design (keyboard docking needs its own interaction model — see commit 8c9975b).

## Notable decisions

- Primitives stay internal: `@dnd-kit/dom` `^0.5.0` and XState are installed dependencies behind the React adapters, never peers. Split resizing is dashfoo's own (ADR 0006): pure math in `packages/core/src/resize`, CSS layout from the model, and one committed action per gesture. The document has no machine: `useDashfooStore` holds core's pure `History` and owns persistence (ADR 0002 amendment, 2026-10). Core exports the framework-free drag/dock machine from `@dashfoo/core/internal`, with the other names only the React layer uses; applications use the reducer and the React store.
- The model is the single source of truth: plain JSON-serializable object, invariants self-heal after every action.
- Unlike the library template, this repo keeps Playwright e2e (extra `e2e.yml` workflow) — dnd-kit drag behavior is untestable in jsdom. `publish-checks.yml` adds typecheck + publint + @arethetypeswrong on the published packages.
- This repo follows the fleet's `library` profile (template: `~/dev/acme-package`, verified by `~/dev/standy`).

## Design-system linting

Run `pnpm lint` after changes and fix every error. `oxlint.config.ts` registers `@shadcn/lint` and enforces all six rules as errors: component contracts, known Tailwind classes, static component class names, semantic colors, theme or scale values, and class-based styling. Use CSS custom properties for runtime geometry and named theme tokens for custom values. Use component variants for appearance and layout classes at call sites. All six rules also apply inside primitive directories. Shared styles belong to component variants or the owning stylesheet. Keep theme discovery local to each app. Exact class-merging fixture allowances apply only to the named test files.

`not-prose` is supplied by Fumadocs typography selectors and is allowed only in the docs app. The `shell` and `body` classes in `panel.test.tsx` test class forwarding. Compose popover triggers with `render={<Button />}` and upstream button variants.

## Upstream UI components

Keep registry modules in `apps/docs/components/ui` aligned with the configured shadcn Base UI APIs. Preserve branding in semantic theme tokens, load `shadcn/tailwind.css`, and place product compositions outside the primitive directory. Run `pnpm check:shadcn` along with the normal validation suite; read `apps/docs/SHADCN.md` before updating the reviewed source lock.
