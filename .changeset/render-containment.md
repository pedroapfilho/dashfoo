---
"@dashfoo/core": patch
"@dashfoo/react": patch
---

An action now renders only what it changed. The reducer hands back every node an action left alone, so a tab, tabset or row keeps its identity until something edits it, and a component memoized on its `node` skips the rest. The layout uses this itself: selecting a tab renders that tabset and no tab panel, where it used to render every tabset and every panel twice. A vetoed close no longer takes the focus when the same tab is removed later.
