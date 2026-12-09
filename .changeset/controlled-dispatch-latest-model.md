---
"@dashfoo/react": patch
"@dashfoo/core": patch
---

- A controlled layout reduces every action from the model on screen. A `dispatch` held across renders, such as the one a splitter drag commits with on release, used to reduce from the model it was created with and undo whatever changed in between.
- A tabset lifted out of a nested row that collapsed no longer keeps the `size`, `min`, `max` and `enableResize` it had inside that row when the row ran along the other axis.
