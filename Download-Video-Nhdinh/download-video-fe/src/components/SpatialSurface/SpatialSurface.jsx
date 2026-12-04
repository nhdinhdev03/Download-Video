import { useCallback, useEffect, useRef } from "react";

function canUseSpatialTilt() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * Lightweight, GPU-composited 3D pointer tilt & specular sheen wrapper.
 * Automatically disables on touch/coarse pointers, under prefers-reduced-motion,
 * or when `disabled` is true.
 */
export default function SpatialSurface({
  as: Tag = "div",
  maxTilt = 5,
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

  useEffect(() => {
    if (disabled && ref.current) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ref.current.classList.remove("is-tilting");
      ref.current.style.setProperty("--rx", "0deg");
      ref.current.style.setProperty("--ry", "0deg");
      ref.current.style.setProperty("--mx", "50%");
      ref.current.style.setProperty("--my", "30%");
    }
  }, [disabled]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerEnter = useCallback(
    (e) => {
      if (
        !disabled &&
        ref.current &&
        (e.pointerType === "mouse" || !e.pointerType) &&
        canUseSpatialTilt()
      ) {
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
        ref.current &&
        (e.pointerType === "mouse" || !e.pointerType) &&
        canUseSpatialTilt()
      ) {
        const node = ref.current;
        const clientX = e.clientX;
        const clientY = e.clientY;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          const rect = node.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const nx = Math.max(
            -0.5,
            Math.min(0.5, (clientX - rect.left) / rect.width - 0.5)
          );
          const ny = Math.max(
            -0.5,
            Math.min(0.5, (clientY - rect.top) / rect.height - 0.5)
          );
          const rx = (-ny * 2 * maxTilt).toFixed(2);
          const ry = (nx * 2 * maxTilt).toFixed(2);
          const mx = ((nx + 0.5) * 100).toFixed(1);
          const my = ((ny + 0.5) * 100).toFixed(1);
          node.style.setProperty("--rx", `${rx}deg`);
          node.style.setProperty("--ry", `${ry}deg`);
          node.style.setProperty("--mx", `${mx}%`);
          node.style.setProperty("--my", `${my}%`);
        });
      }
      onPointerMove?.(e);
    },
    [disabled, maxTilt, onPointerMove]
  );

  const handlePointerLeave = useCallback(
    (e) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (ref.current) {
        ref.current.classList.remove("is-tilting");
        ref.current.style.setProperty("--rx", "0deg");
        ref.current.style.setProperty("--ry", "0deg");
        ref.current.style.setProperty("--mx", "50%");
        ref.current.style.setProperty("--my", "30%");
      }
      onPointerLeave?.(e);
    },
    [onPointerLeave]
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
