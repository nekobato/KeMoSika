import { onScopeDispose, readonly, ref } from "vue";
import type { ScrollDirection } from "@shared/types";

import { createScrollActivityTracker } from "../../../../shared/scrollActivity.ts";
export * from "../../../../shared/scrollActivity.ts";

/** Provides scope-bound reactive scroll activity for the visualizer. */
export const useScrollActivity = () => {
  const directions = ref<ScrollDirection[]>([]);
  const tracker = createScrollActivityTracker({
    onChange: (nextDirections) => {
      directions.value = [...nextDirections];
    }
  });

  onScopeDispose(tracker.reset);

  return {
    directions: readonly(directions),
    registerDirection: tracker.register
  };
};
