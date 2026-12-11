import { useEffect, useRef } from "react";
import { FaArrowDown } from "react-icons/fa";
import "./HeroMediaStage.scss";

function canAnimateStage() {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.perf === "lite") return false;
  const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  return Boolean(fine && !reduced);
}

/**
 * Signature 3D Spatial Pipeline Stage for the Hero section.
 * - Pure CSS 3D + inline SVG + GPU transforms (zero WebGL / heavy dependencies).
 * - Pointer parallax uses cached rect + single rAF + CSS custom properties (0 React re-renders).
 * - Automatically pauses offscreen via IntersectionObserver and when tab is hidden.
 * - Gracefully simplifies on touchscreens, < 768px viewports, reduced motion, and Lite mode.
 */
export default function HeroMediaStage({
  activePlatformId,
  detectedPlatformId,
  children,
}) {
  const stageRef = useRef(null);
  const rectRef = useRef(null);
  const rafRef = useRef(0);
  const visibleRef = useRef(true);
  const pointerRef = useRef({ x: 0, y: 0, gx: 50, gy: 24 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;

    let io = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          visibleRef.current = Boolean(entries[0]?.isIntersecting);
          if (!visibleRef.current && rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = 0;
          }
        },
        { threshold: 0.05 }
      );
      io.observe(el);
    }

    const onVisibility = () => {
      if (document.hidden && rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const commitFrame = () => {
    rafRef.current = 0;
    const el = stageRef.current;
    if (!el || !visibleRef.current || document.hidden) return;
    const { x, y, gx, gy } = pointerRef.current;
    el.style.setProperty("--hero-rx", `${(-y * 4.5).toFixed(2)}deg`);
    el.style.setProperty("--hero-ry", `${(x * 5.5).toFixed(2)}deg`);
    el.style.setProperty("--hero-px", `${(x * 10).toFixed(1)}px`);
    el.style.setProperty("--hero-py", `${(y * 8).toFixed(1)}px`);
    el.style.setProperty("--hero-gx", `${gx.toFixed(1)}%`);
    el.style.setProperty("--hero-gy", `${gy.toFixed(1)}%`);
  };

  const handlePointerEnter = () => {
    if (!canAnimateStage()) return;
    rectRef.current = stageRef.current?.getBoundingClientRect() || null;
  };

  const handlePointerMove = (e) => {
    if (!canAnimateStage() || !visibleRef.current || document.hidden) return;
    const rect =
      rectRef.current || stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    rectRef.current = rect;

    const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));
    pointerRef.current = {
      x: nx * 2,
      y: ny * 2,
      gx: ((e.clientX - rect.left) / rect.width) * 100,
      gy: ((e.clientY - rect.top) / rect.height) * 100,
    };

    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(commitFrame);
    }
  };

  const handlePointerLeave = () => {
    rectRef.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--hero-rx", "0deg");
    el.style.setProperty("--hero-ry", "0deg");
    el.style.setProperty("--hero-px", "0px");
    el.style.setProperty("--hero-py", "0px");
    el.style.setProperty("--hero-gx", "50%");
    el.style.setProperty("--hero-gy", "24%");
  };

  const isLocked = Boolean(detectedPlatformId);

  return (
    <div
      ref={stageRef}
      className={
        "ts-hero-stage" +
        (isLocked ? " is-signal-locked" : "") +
        ` is-platform-${activePlatformId}`
      }
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Ambient architectural depth plane + SVG download trajectory */}
      <div className="ts-hero-stage-backdrop" aria-hidden="true">
        <div className="ts-hero-depth-frame ts-hero-depth-back">
          <span className="ts-hero-frame-tag">4K · 60FPS</span>
          <span className="ts-hero-frame-tag">MP4 / MP3</span>
        </div>

        <svg
          className="ts-hero-trajectory"
          viewBox="0 0 420 260"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            className="ts-hero-beam-track"
            d="M28 18 C 145 18, 210 92, 376 226"
          />
          <path
            className="ts-hero-beam-pulse"
            d="M28 18 C 145 18, 210 92, 376 226"
          />
          <path
            className="ts-hero-beam-track is-secondary"
            d="M210 8 C 256 78, 305 150, 376 226"
          />
        </svg>
      </div>

      {/* Primary Interactive Foreground Deck */}
      <div className="ts-hero-stage-plane">
        <div className="ts-hero-stage-glare" aria-hidden="true" />
        {children}
      </div>

      {/* Floating 3D Download Emblem */}
      <div className="ts-hero-emblem" aria-hidden="true">
        <span className="ts-hero-emblem-ring" />
        <span className="ts-hero-emblem-core">
          <FaArrowDown size={13} />
        </span>
      </div>
    </div>
  );
}
