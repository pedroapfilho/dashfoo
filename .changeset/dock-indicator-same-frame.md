---
"@dashfoo/react": patch
---

The dock indicator moves to a new drop zone without a transition. It used to glide there over 60 ms, which left the highlight behind the pointer for most of a moving drag. `--dashfoo-dock-transition` now defaults to `opacity 60ms`, the idle fade.
