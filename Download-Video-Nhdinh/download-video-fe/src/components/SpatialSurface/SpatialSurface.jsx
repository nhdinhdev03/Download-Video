import { useCallback, useEffect, useRef } from "react";

function canUseSpatialTilt() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  if (document.documentElement?.dataset?.perf === "lite") {
    return false;
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * Lightweight, GPU-composited 3D pointer tilt & specular sheen wrapper.
 * Uses cached bounding rect (no layout reads per pointermove), single dirty-flagged rAF,
 * and automatic IntersectionObserver + visibilitychange shutdown (zero idle loops).
 */
export default function SpatialSurface({
  as: Tag = "div",
  maxTilt = 4,
  glare = true,
  disabled = false,
  className = "",
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
  children,
  ...rest
}) {
  const ref = useRef(null);
  const rafRef = useRef(null);
  const rectRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const visibleRef = useRef(true);
  const activeRef = useRef(false);

  const resetVisuals = useCallback(() => {
    activeRef.current = false;
    rectRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const node = ref.current;
    if (node) {
      node.classList.remove("is-tilting");
      node.style.setProperty("--rx", "0deg");
      node.style.setProperty("--ry", "0deg");
      node.style.setProperty("--mx", "50%");
      node.style.setProperty("--my", "30%");
    }
  }, []);

  useEffect(() => {
    if (disabled) {
      resetVisuals();
    }
  }, [disabled, resetVisuals]);

  useEffect(() => {
    const node = ref.current;
    let observer = null;

    if (node && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const isVisible = entries[0]?.isIntersecting ?? true;
          visibleRef.current = isVisible;
          if (!isVisible && activeRef.current) {
            resetVisuals();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(node);
    }

    const handleVisibility = () => {
      if (document.hidden && activeRef.current) {
        resetVisuals();
      }
    };

    const invalidateRect = () => {
      if (activeRef.current) {
        rectRef.current = null;
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("scroll", invalidateRect, { passive: true });
    window.addEventListener("resize", invalidateRect, { passive: true });

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("scroll", invalidateRect);
      window.removeEventListener("resize", invalidateRect);
      resetVisuals();
    };
  }, [resetVisuals]);

  const flushFrame = useCallback(() => {
    rafRef.current = null;
    const node = ref.current;
    if (!node || !activeRef.current || !visibleRef.current || document.hidden) {
      return;
    }
    const rect = rectRef.current || node.getBoundingClientRect();
    rectRef.current = rect;
    if (rect.width <= 0 || rect.height <= 0) return;

    const { x, y } = pointerRef.current;
    const nx = Math.max(-0.5, Math.min(0.5, (x - rect.left) / rect.width - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, (y - rect.top) / rect.height - 0.5));
    const rx = (-ny * 2 * maxTilt).toFixed(2);
    const ry = (nx * 2 * maxTilt).toFixed(2);
    const mx = ((nx + 0.5) * 100).toFixed(1);
    const my = ((ny + 0.5) * 100).toFixed(1);

    node.style.setProperty("--rx", `${rx}deg`);
    node.style.setProperty("--ry", `${ry}deg`);
    node.style.setProperty("--mx", `${mx}%`);
    node.style.setProperty("--my", `${my}%`);
  }, [maxTilt]);

  const handlePointerEnter = useCallback(
    (e) => {
      if (
        !disabled &&
        ref.current &&
        visibleRef.current &&
        !document.hidden &&
        (e.pointerType === "mouse" || !e.pointerType) &&
        canUseSpatialTilt()
      ) {
        activeRef.current = true;
        rectRef.current = ref.current.getBoundingClientRect();
        ref.current.classList.add("is-tilting");
      }
      onPointerEnter?.(e);
    },
    [disabled, onPointerEnter]
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (
        !disabled &&
        activeRef.current &&
        visibleRef.current &&
        !document.hidden &&
        (e.pointerType === "mouse" || !e.pointerType)
      ) {
        pointerRef.current.x = e.clientX;
        pointerRef.current.y = e.clientY;
        if (rafRef.current === null) {
          rafRef.current = requestAnimationFrame(flushFrame);
        }
      }
      onPointerMove?.(e);
    },
    [disabled, flushFrame, onPointerMove]
  );

  const handlePointerLeave = useCallback(
    (e) => {
      resetVisuals();
      onPointerLeave?.(e);
    },
    [resetVisuals, onPointerLeave]
  );

  const classes = [
    "ts-spatial",
    glare && !disabled ? "has-glare" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag
      ref={ref}
      className={classes}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      {...rest}
    >
      {children}
    </Tag>
  );
}
