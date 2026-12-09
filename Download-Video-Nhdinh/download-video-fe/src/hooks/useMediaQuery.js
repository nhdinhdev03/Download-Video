import { useEffect, useState } from "react";

/**
 * Reactive CSS media query hook with safe fallback for SSR/jsdom.
 * Prevents mounting duplicate desktop and mobile navigation trees simultaneously.
 */
export function useMediaQuery(query, fallback = true) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return fallback;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mq = window.matchMedia(query);
    setMatches(mq.matches);

    const onChange = (e) => setMatches(e.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener?.(onChange);
    return () => mq.removeListener?.(onChange);
  }, [query]);

  return matches;
}
