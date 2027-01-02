import { useEffect } from "react";

export function useScrollProgress(progressBarRef) {
  useEffect(() => {
    const bar = progressBarRef.current;
    if (!bar) return;
    let frame = 0;
    let maxScroll = 0;

    function update() {
      frame = 0;
      const y = window.scrollY;
      const fraction = maxScroll > 0 ? Math.max(0, Math.min(1, y / maxScroll)) : 0;
      bar.style.transform = `scaleX(${fraction})`;
      bar.style.opacity = y > 16 && maxScroll > 60 ? "1" : "0";
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function measure() {
      maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      schedule();
    }

    // Content can change height after routing, previews and history updates.
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(document.body);
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(frame);
    };
  }, [progressBarRef]);
}
