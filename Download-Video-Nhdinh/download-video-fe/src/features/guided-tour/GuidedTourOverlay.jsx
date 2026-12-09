import { useCallback, useEffect, useState } from "react";
import { FaArrowLeft, FaArrowRight, FaTimes } from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";
import { useGuidedTour } from "./GuidedTourContext";
import "./GuidedTour.scss";

export default function GuidedTourOverlay() {
  const { t } = useI18n();
  const {
    active,
    stepIndex,
    totalSteps,
    currentStep,
    stopTour,
    nextStep,
    prevStep,
  } = useGuidedTour();
  const [rect, setRect] = useState(null);

  const measure = useCallback(() => {
    if (!active || !currentStep?.selector || typeof document === "undefined") {
      setRect(null);
      return;
    }
    const el = document.querySelector(currentStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      setRect(null);
      return;
    }
    setRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  }, [active, currentStep]);

  useEffect(() => {
    if (!active || !currentStep?.selector) return undefined;
    const el = document.querySelector(currentStep.selector);
    if (el) {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView?.({
        behavior: reduced ? "auto" : "smooth",
        block: "center",
      });
    }
    measure();
    const timer = setTimeout(measure, 240);
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [active, currentStep, measure]);

  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stopTour();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nextStep();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevStep();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, stopTour, nextStep, prevStep]);

  if (!active || !currentStep) return null;

  const isLast = stepIndex + 1 >= totalSteps;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;

  // Smart tooltip positioning so it stays fully inside viewport on desktop & mobile
  let cardStyle = {};
  if (rect && vw > 600) {
    const placeBelow = rect.top + rect.height + 210 < vh;
    const top = placeBelow
      ? Math.min(vh - 200, rect.top + rect.height + 14)
      : Math.max(16, rect.top - 196);
    const left = Math.max(16, Math.min(vw - 376, rect.left));
    cardStyle = { top: `${top}px`, left: `${left}px` };
  }

  return (
    <div
      className="ts-tour-root"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ts-tour-title"
    >
      <div className="ts-tour-dim" onClick={stopTour} aria-hidden="true" />

      {rect && (
        <div
          className="ts-tour-spotlight"
          style={{
            top: `${Math.max(4, rect.top - 6)}px`,
            left: `${Math.max(4, rect.left - 6)}px`,
            width: `${rect.width + 12}px`,
            height: `${rect.height + 12}px`,
          }}
          aria-hidden="true"
        />
      )}

      <div className="ts-tour-card" style={cardStyle}>
        <div className="ts-tour-head">
          <span className="ts-tour-step-pill">
            {t("tour.stepCounter", { current: stepIndex + 1, total: totalSteps })}
          </span>
          <button
            type="button"
            className="ts-tour-close"
            onClick={stopTour}
            aria-label={t("tour.closeAria")}
          >
            <FaTimes size={12} aria-hidden="true" />
          </button>
        </div>

        <h3 id="ts-tour-title">{t(currentStep.titleKey)}</h3>
        <p>{t(currentStep.bodyKey)}</p>

        <div className="ts-tour-foot">
          <button type="button" className="ts-tour-skip" onClick={stopTour}>
            {t("tour.skip")}
          </button>
          <div className="ts-tour-nav">
            <button
              type="button"
              className="ts-btn ts-btn-ghost"
              disabled={stepIndex === 0}
              onClick={prevStep}
            >
              <FaArrowLeft size={11} aria-hidden="true" />
              <span>{t("tour.prev")}</span>
            </button>
            <button
              type="button"
              className="ts-btn ts-btn-accent"
              onClick={nextStep}
            >
              <span>{isLast ? t("tour.finish") : t("tour.next")}</span>
              {!isLast && <FaArrowRight size={11} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
