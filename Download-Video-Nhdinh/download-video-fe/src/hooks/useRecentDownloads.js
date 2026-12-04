import { useCallback, useEffect, useState } from "react";
import {
  clearRecentHistory,
  readRecentHistory,
  RECENT_STORAGE_KEY,
  RECENT_UPDATED_EVENT,
  removeRecentItem,
} from "../utils/recentHistory";

export function useRecentDownloads() {
  const [items, setItems] = useState(() => readRecentHistory());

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
      window.removeEventListener(RECENT_UPDATED_EVENT, handleCustom);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);

  const removeItem = useCallback((url) => {
    setItems(removeRecentItem(url));
  }, []);

  const clearAll = useCallback(() => {
    setItems(clearRecentHistory());
  }, []);

  return {
    items,
    removeItem,
    clearAll,
    refresh,
  };
}
