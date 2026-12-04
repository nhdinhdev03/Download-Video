import { useCallback, useEffect, useRef, useState } from "react";
import { fetchServerHealth } from "../utils/api";

export function useServerHealth() {
  const [status, setStatus] = useState("checking");
  const [info, setInfo] = useState(null);
  const controllerRef = useRef(null);

  const check = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("checking");

    try {
      const data = await fetchServerHealth(controller.signal);
      if (controller.signal.aborted) return;
      setInfo(data);
      setStatus(data?.ok ? "online" : "degraded");
    } catch {
      if (controller.signal.aborted) return;
      setInfo(null);
      setStatus("offline");
    }
  }, []);

  useEffect(() => {
    check();
    return () => controllerRef.current?.abort();
  }, [check]);

  return { status, info, retry: check };
}
