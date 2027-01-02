import { useCallback, useEffect, useRef, useState } from "react";
import { getCachedServerHealth } from "../utils/api";

export function useServerHealth() {
  const [health, setHealth] = useState({ status: "checking", info: null });
  const sequence = useRef(0);

  const check = useCallback(async (refresh) => {
    const current = ++sequence.current;
    if (refresh) setHealth({ status: "checking", info: null });
    try {
      const info = await getCachedServerHealth({ refresh });
      if (sequence.current !== current) return;
      setHealth({ status: info?.ok ? "online" : "degraded", info });
    } catch {
      if (sequence.current === current) setHealth({ status: "offline", info: null });
    }
  }, []);

  useEffect(() => {
    check(false);
    return () => { sequence.current++; };
  }, [check]);

  const retry = useCallback(() => check(true), [check]);
  return { ...health, retry };
}
