import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearRecentHistory,
  readRecentHistory,
  RECENT_STORAGE_KEY,
  RECENT_UPDATED_EVENT,
  removeRecentItem,
  restoreRecentHistory,
} from "../utils/recentHistory";

const UNDO_TIMEOUT_MS = 8000;

export function useRecentDownloads() {
  const [items, setItems] = useState(() => readRecentHistory());
  const [undoState, setUndoState] = useState(null);
  const undoTimerRef = useRef(null);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const dismissUndo = useCallback(() => {
    clearUndoTimer();
    setUndoState(null);
  }, [clearUndoTimer]);

  const scheduleUndo = useCallback(
    (nextUndo) => {
      clearUndoTimer();
      setUndoState(nextUndo);
      undoTimerRef.current = setTimeout(() => {
        undoTimerRef.current = null;
        setUndoState(null);
      }, UNDO_TIMEOUT_MS);
    },
    [clearUndoTimer]
  );

  const refresh = useCallback(() => {
    setItems(readRecentHistory());
  }, []);

  useEffect(() => {
    const handleCustom = () => refresh();
    const handleStorage = (event) => {
      if (!event.key || event.key === RECENT_STORAGE_KEY) {
        refresh();
      }
    };

    window.addEventListener(RECENT_UPDATED_EVENT, handleCustom);
    window.addEventListener("storage", handleStorage);
    return () => {
      clearUndoTimer();
      window.removeEventListener(RECENT_UPDATED_EVENT, handleCustom);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh, clearUndoTimer]);

  const removeItem = useCallback(
    (url) => {
      const snapshot = readRecentHistory();
      const next = removeRecentItem(url);
      setItems(next);
      if (snapshot.length > next.length) {
        scheduleUndo({ kind: "single", count: 1, snapshot });
      }
    },
    [scheduleUndo]
  );

  const clearAll = useCallback(() => {
    const snapshot = readRecentHistory();
    const next = clearRecentHistory();
    setItems(next);
    if (snapshot.length > 0) {
      scheduleUndo({ kind: "all", count: snapshot.length, snapshot });
    }
  }, [scheduleUndo]);

  const undoLastRemoval = useCallback(() => {
    if (!undoState?.snapshot) return;
    const restored = restoreRecentHistory(undoState.snapshot);
    setItems(restored);
    dismissUndo();
  }, [undoState, dismissUndo]);

  return {
    items,
    undoState,
    removeItem,
    clearAll,
    undoLastRemoval,
    dismissUndo,
    refresh,
  };
}
