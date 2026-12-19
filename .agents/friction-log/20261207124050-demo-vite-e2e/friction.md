---
title: 'demo-vite e2e and bench files are in no tsconfig, so type-aware lint has no ES2023 lib or node types there'
severity: 'minor'
issue: 'pedroapfilho/dashfoo#258'
---

### Expected Behavior

A Playwright file under `apps/demo-vite/e2e` or `apps/demo-vite/bench` can call `Array#toSorted` and read `process.env` like the configs beside it, and the lint the pre-commit hook runs on it agrees with `pnpm verify`.

### Current Behavior

Those files are in neither `tsconfig.json` (`include: ["src"]`) nor `tsconfig.node.json` (the two config files). Type-aware oxlint falls back to defaults there: `toSorted` is `TS2550`, `process` is `TS2591`, and the `v` regex flag is `TS1501`, while `unicorn/no-array-sort` rejects the `sort()` that would replace `toSorted`. Adding the folder to `tsconfig.node.json` is not an option either: that project is `composite`, so `tsc -b` emits a `.js` and `.d.ts` next to every file it includes, and each new config file needs its own `.gitignore` lines.

### Possible Solution

A third `tsconfig.e2e.json` with `noEmit`, `lib: ["ESNext", "DOM"]` and `types: ["node"]` covering `e2e` and `bench`, referenced by the lint and by `typecheck`.

### Minimal Reproducible Example

Add `const sorted = [3, 1, 2].toSorted((a, b) => a - b);` to any spec in `apps/demo-vite/e2e` and run `pnpm --filter demo-vite exec oxlint e2e`.

### Context

Hit while adding `apps/demo-vite/bench/resize.bench.ts`. It sorts through a typed array with a lint exemption instead.
