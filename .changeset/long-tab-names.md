---
"@dashfoo/react": patch
"@dashfoo/theme": patch
---

Tabs keep to one line instead of wrapping when a strip runs out of room: a long name truncates with an ellipsis and carries the full name in its `title`, the theme caps a tab at `16rem`, the overflow menu scrolls past `20rem` and truncates long entries, and the drag preview chip truncates its label. Panel titles break long unbroken strings instead of overflowing.
