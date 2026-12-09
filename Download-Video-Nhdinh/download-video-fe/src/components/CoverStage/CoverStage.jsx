import { memo, useCallback, useEffect, useRef, useState } from "react";
import "./CoverStage.scss";

const MAX_TILT_DEG = 2.5;
const PARALLAX_PX = 6;

function canUseFinePointerDepth() {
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
 * Reserved-height 2-layer CSS perspective cover stage.
 * - Strictly isolates tilt & soft highlight to the artwork plane (.ts-cover-tilt-plane).
 * - Keeps HUD badges, text, and surrounding buttons 100% stationary.
 * - Zero layout shift across standby, loading, landscape, vertical (9:16), and broken cover states.
 * - Zero React re-renders per pointer move; cached rect; automatic idle cleanup.
 */
function CoverStage({
  platformId,
  platformName,
  icon: Icon,
  specTag,
  channelCode,
  preview,
  isLoading = false,
  showThumb = false,
  onThumbError,
  durationStr = "",
  portraitLabel = "Dọc",
}) {
  const stageRef = useRef(null);
  const planeRef = useRef(null);
  const rectRef = useRef(null);
  const rafRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const visibleRef = useRef(true);
  const activeRef = useRef(false);

  const [naturalPortrait, setNaturalPortrait] = useState(false);

  useEffect(() => {
    setNaturalPortrait(false);
  }, [preview?.image]);

  const isPortrait = Boolean(
    (preview?.width && preview?.height && preview.height > preview.width) ||
      naturalPortrait
  );

  const resetPlane = useCallback(() => {
    activeRef.current = false;
    rectRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const plane = planeRef.current;
    if (plane) {
      plane.classList.remove("is-interacting");
      plane.style.setProperty("--rx", "0deg");
      plane.style.setProperty("--ry", "0deg");
      plane.style.setProperty("--bg-x", "0px");
      plane.style.setProperty("--bg-y", "0px");
      plane.style.setProperty("--glare-x", "50%");
      plane.style.setProperty("--glare-y", "35%");
    }
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    let observer = null;

    if (stage && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const isVisible = entries[0]?.isIntersecting ?? true;
          visibleRef.current = isVisible;
          if (!isVisible && activeRef.current) {
            resetPlane();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(stage);
    }

    const handleVisibility = () => {
      if (document.hidden && activeRef.current) {
        resetPlane();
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
      resetPlane();
    };
  }, [resetPlane]);

  const flushFrame = useCallback(() => {
    rafRef.current = null;
    const stage = stageRef.current;
    const plane = planeRef.current;
    if (!stage || !plane || !activeRef.current || !visibleRef.current || document.hidden) {
      return;
    }
    const rect = rectRef.current || stage.getBoundingClientRect();
    rectRef.current = rect;
    if (rect.width <= 0 || rect.height <= 0) return;

    const { x, y } = pointerRef.current;
    const nx = Math.max(-0.5, Math.min(0.5, (x - rect.left) / rect.width - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, (y - rect.top) / rect.height - 0.5));

    const rx = (-ny * 2 * MAX_TILT_DEG).toFixed(2);
    const ry = (nx * 2 * MAX_TILT_DEG).toFixed(2);
    const bgX = (-nx * 2 * PARALLAX_PX).toFixed(2);
    const bgY = (-ny * 2 * PARALLAX_PX).toFixed(2);
    const gx = ((nx + 0.5) * 100).toFixed(1);
    const gy = ((ny + 0.5) * 100).toFixed(1);

    plane.style.setProperty("--rx", `${rx}deg`);
    plane.style.setProperty("--ry", `${ry}deg`);
    plane.style.setProperty("--bg-x", `${bgX}px`);
    plane.style.setProperty("--bg-y", `${bgY}px`);
    plane.style.setProperty("--glare-x", `${gx}%`);
    plane.style.setProperty("--glare-y", `${gy}%`);
  }, []);

  const handlePointerEnter = useCallback((e) => {
    if (
      stageRef.current &&
      planeRef.current &&
      visibleRef.current &&
      !document.hidden &&
      (e.pointerType === "mouse" || !e.pointerType) &&
      canUseFinePointerDepth()
    ) {
      activeRef.current = true;
      rectRef.current = stageRef.current.getBoundingClientRect();
      planeRef.current.classList.add("is-interacting");
    }
  }, []);

  const handlePointerMove = useCallback(
    (e) => {
      if (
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
    },
    [flushFrame]
  );

  const handlePointerLeave = useCallback(() => {
    resetPlane();
  }, [resetPlane]);

  const stageState = isLoading && !preview
    ? "loading"
    : preview
    ? showThumb
      ? "ready"
      : "fallback"
    : "standby";

  const revealKey = preview ? `${preview.id || preview.sourceUrl || "ready"}-${showThumb ? "img" : "fb"}` : stageState;

  return (
    <div
      ref={stageRef}
      className={`ts-cover-stage is-${stageState}` + (isPortrait ? " is-portrait" : "")}
      data-platform={platformId}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Only this inner artwork plane responds to fine-pointer 2-layer CSS perspective */}
      <div
        key={revealKey}
        ref={planeRef}
        className={
          "ts-cover-tilt-plane" +
          (preview ? " is-reveal" : "")
        }
      >
        {stageState === "loading" && (
          <div className="ts-cover-skeleton" aria-hidden="true">
            <span className="ts-cover-skel-shimmer" />
            <div className="ts-cover-skel-badge">
              <span className={`ts-dl-badge ts-dl-badge-${platformId}`}>
                <Icon />
              </span>
            </div>
          </div>
        )}

        {stageState === "standby" && (
          <div className="ts-cover-standby" aria-hidden="true">
            <span className="ts-vf-corner tl" />
            <span className="ts-vf-corner tr" />
            <span className="ts-vf-corner bl" />
            <span className="ts-vf-corner br" />
            <div className="ts-cover-standby-core">
              <span className={`ts-dl-badge ts-dl-badge-${platformId}`}>
                <Icon />
              </span>
              <strong>{specTag}</strong>
            </div>
          </div>
        )}

        {stageState === "ready" && (
          <>
            {/* Layer 1: Atmospheric depth backdrop (prevents black bars on vertical 9:16 videos) */}
            <div className="ts-cover-layer-bg" aria-hidden="true">
              <img
                src={preview.image}
                alt=""
                decoding="async"
                loading="eager"
              />
            </div>

            {/* Layer 2: Crisp foreground artwork */}
            <div className="ts-cover-layer-fg">
              <img
                src={preview.image}
                alt={preview.title || `Video ${platformName}`}
                decoding="async"
                loading="eager"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalPortrait(img.naturalHeight > img.naturalWidth);
                  }
                }}
                onError={() => onThumbError?.()}
              />
            </div>
          </>
        )}

        {stageState === "fallback" && (
          <div className="ts-cover-fallback" aria-hidden="true">
            <span className="ts-vf-corner tl" />
            <span className="ts-vf-corner tr" />
            <span className="ts-vf-corner bl" />
            <span className="ts-vf-corner br" />
            <div className="ts-cover-standby-core">
              <span className={`ts-dl-badge ts-dl-badge-${platformId}`}>
                <Icon />
              </span>
              <strong>{platformName}</strong>
              <span className="ts-cover-channel">{specTag}</span>
            </div>
          </div>
        )}

        {/* Layer 3: Soft directional sheen on fine-pointer hover */}
        <div className="ts-cover-sheen" aria-hidden="true" />
      </div>

      {/* Stationary HUD badges — strictly outside the tilting plane so text never wobbles */}
      <div className="ts-cover-hud" aria-hidden="true">
        <span className="ts-cover-pill ts-cover-pill-platform">
          <Icon size={11} />
          <span>{platformName}</span>
        </span>

        <div className="ts-cover-hud-bottom">
          {isPortrait && preview && (
            <span className="ts-cover-pill">{portraitLabel}</span>
          )}
          {durationStr && (
            <span className="ts-cover-pill ts-cover-pill-mono">
              {durationStr}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(CoverStage);
