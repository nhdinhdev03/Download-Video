import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Shared clipboard copy helper with automatic status reset and unmount cleanup.
 * Supports single-target copy (default key) or multi-item lists (keyed by item URL/id).
 */
export function useClipboardCopy(resetMs = 1800) {
  const [copiedKey, setCopiedKey] = useState("");
  const [errorKey, setErrorKey] = useState("");
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const resetCopy = useCallback(() => {
    clearTimer();
    setCopiedKey("");
    setErrorKey("");
  }, [clearTimer]);

  const copy = useCallback(
    async (text, key = "default") => {
      if (!text) return false;
      try {
        await navigator.clipboard.writeText(text);
        setErrorKey("");
        setCopiedKey(key);
        clearTimer();
        timerRef.current = setTimeout(() => {
          setCopiedKey("");
          timerRef.current = null;
        }, resetMs);
        return true;
      } catch {
        clearTimer();
        setCopiedKey("");
        setErrorKey(key);
        return false;
      }
    },
    [clearTimer, resetMs]
  );

  return { copiedKey, errorKey, copy, resetCopy };
}
