---
"@dashfoo/react": patch
---

Moving or resizing a float no longer restyles everything inside it on each frame. The gesture now writes `translate`, `width` and `height` straight onto the panel and commits the geometry on release, so a move does no layout at all. A resized edge stops at the float layer's edge, and a controlled host that keeps the old geometry gets the float back where it was.
