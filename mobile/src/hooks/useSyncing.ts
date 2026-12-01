import { useCallback, useRef, useState } from "react";

/** Tracks in-flight background syncs for a subtle UI badge. */
export function useSyncing() {
  const [syncing, setSyncing] = useState(false);
  const count = useRef(0);

  const beginSync = useCallback(() => {
    count.current += 1;
    setSyncing(true);
  }, []);

  const endSync = useCallback(() => {
    count.current = Math.max(0, count.current - 1);
    if (count.current === 0) setSyncing(false);
  }, []);

  return { syncing, beginSync, endSync };
}
