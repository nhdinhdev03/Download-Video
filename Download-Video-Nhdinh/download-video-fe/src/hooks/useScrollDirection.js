import { useEffect, useState } from "react";

/**
 * Lightweight, rAF-coalesced scroll hook.
 * Only triggers React state updates when boolean thresholds cross
 * (`scrolled`, `compact`, `showBackToTop`) and updates the optional
 * `progressBarRef` directly via GPU `scaleX()` with zero per-pixel React renders.
 */
export function useScrollDirection(progressBarRef) {
  const [state, setState] = useState({
    scrolled: false,
    compact: false,
    showBackToTop: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY || window.pageYOffset || 0;
      const docEl = document.documentElement;
      const maxScroll = Math.max(
        0,
        (docEl.scrollHeight || 0) - (window.innerHeight || 0)
      );
      const progress = maxScroll > 20 ? Math.min(1, Math.max(0, y / maxScroll)) : 0;

      if (progressBarRef?.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
        progressBarRef.current.style.opacity = y > 16 && maxScroll > 60 ? "1" : "0";
      }

      const nextScrolled = y > 14;
      const nextCompact = y > 96;
      const nextShowTop = y > 320;

      setState((prev) => {
        if (
          prev.scrolled === nextScrolled &&
          prev.compact === nextCompact &&
          prev.showBackToTop === nextShowTop
        ) {
          return prev;
        }
        return {
          scrolled: nextScrolled,
          compact: nextCompact,
          showBackToTop: nextShowTop,
        };
      });
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [progressBarRef]);

  return state;
}
