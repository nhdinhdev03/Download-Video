import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { onPlatformEvent } from "../../shared/services/platformBus";

const GuidedTourContext = createContext(null);

export const TOUR_STEPS = [
  {
    id: "header",
    selector: '[data-xray="app-header"]',
    titleKey: "tour.steps.headerTitle",
    bodyKey: "tour.steps.headerBody",
  },
  {
    id: "core-tool",
    selector: '[data-xray="quick-url-bar"], [data-xray="downloader-card"]',
    titleKey: "tour.steps.coreTitle",
    bodyKey: "tour.steps.coreBody",
  },
  {
    id: "assistant",
    selector: '[data-xray="floating-dock"]',
    titleKey: "tour.steps.assistantTitle",
    bodyKey: "tour.steps.assistantBody",
  },
];

export function GuidedTourProvider({ children }) {
  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const startTour = useCallback(() => {
    setStepIndex(0);
    setActive(true);
  }, []);

  const stopTour = useCallback(() => {
    setActive(false);
  }, []);

  const nextStep = useCallback(() => {
    setStepIndex((idx) => {
      if (idx + 1 >= TOUR_STEPS.length) {
        setActive(false);
        return 0;
      }
      return idx + 1;
    });
  }, []);

  const prevStep = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  useEffect(() => {
    const u1 = onPlatformEvent("tour:start", startTour);
    const u2 = onPlatformEvent("tour:next", nextStep);
    const u3 = onPlatformEvent("tour:prev", prevStep);
    const u4 = onPlatformEvent("tour:stop", stopTour);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [startTour, nextStep, prevStep, stopTour]);

  const value = useMemo(
    () => ({
      active,
      stepIndex,
      totalSteps: TOUR_STEPS.length,
      currentStep: TOUR_STEPS[stepIndex] || TOUR_STEPS[0],
      startTour,
      stopTour,
      nextStep,
      prevStep,
    }),
    [active, stepIndex, startTour, stopTour, nextStep, prevStep]
  );

  return (
    <GuidedTourContext.Provider value={value}>
      {children}
    </GuidedTourContext.Provider>
  );
}

export function useGuidedTour() {
  const ctx = useContext(GuidedTourContext);
  if (!ctx) {
    return {
      active: false,
      stepIndex: 0,
      totalSteps: 0,
      currentStep: null,
      startTour: () => {},
      stopTour: () => {},
      nextStep: () => {},
      prevStep: () => {},
    };
  }
  return ctx;
}
