"use client";

import { useLayoutEffect, useState } from "react";
import type { StoreApi } from "zustand";
import { shallow } from "zustand/shallow";

/**
 * A store created once from the first snapshot and re-synced with every render's,
 * so subscribers re-render only for the slices they select. A layout effect, so
 * children read it before paint; skipped when nothing changed, so the state keeps its identity.
 */
const useMirroredStore = <State, Snapshot extends Partial<State>>(
  create: (initial: Snapshot) => StoreApi<State>,
  snapshot: Snapshot,
): StoreApi<State> => {
  const [store] = useState(() => create(snapshot));

  useLayoutEffect(() => {
    const state = store.getState();

    if (!shallow(state, { ...state, ...snapshot })) {
      store.setState(snapshot);
    }
  });

  return store;
};

export { useMirroredStore };
