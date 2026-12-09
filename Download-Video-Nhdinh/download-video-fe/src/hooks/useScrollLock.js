import { useEffect } from "react";

/**
 * Locks background document scrolling while an overlay/drawer is open,
 * preserves scrollbar gutter width to avoid horizontal layout shift,
 * and restores the exact scroll position when unlocked.
 */
export function useScrollLock(locked) {
  useEffect(() => {
    if (!locked || typeof window === "undefined" || typeof document === "undefined") {
      return undefined;
    }

    const body = document.body;
    const docEl = document.documentElement;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const scrollbarWidth = Math.max(0, window.innerWidth - docEl.clientWidth);

    const prevPosition = body.style.position;
    const prevTop = body.style.top;
    const prevLeft = body.style.left;
    const prevRight = body.style.right;
    const prevWidth = body.style.width;
    const prevOverflow = body.style.overflow;
    const prevPaddingRight = body.style.paddingRight;

    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      body.style.position = prevPosition;
      body.style.top = prevTop;
      body.style.left = prevLeft;
      body.style.right = prevRight;
      body.style.width = prevWidth;
      body.style.overflow = prevOverflow;
      body.style.paddingRight = prevPaddingRight;
      try {
        window.scrollTo?.({ top: scrollY, left: 0, behavior: "instant" });
      } catch {
        window.scrollTo?.(0, scrollY);
      }
    };
  }, [locked]);
}
