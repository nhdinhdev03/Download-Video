import { useEffect, useState } from "react";
import {
  FaCheckCircle,
  FaExclamationTriangle,
  FaInfoCircle,
  FaTimes,
} from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";
import { onPlatformEvent } from "../services/platformBus";
import "./ToastHost.scss";

export default function ToastHost() {
  const { t } = useI18n();
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const timers = new Map();
    const unsub = onPlatformEvent("toast", (toast) => {
      if (!toast?.message) return;
      setToasts((prev) => [...prev.slice(-2), toast]);
      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== toast.id));
        timers.delete(toast.id);
      }, 3600);
      timers.set(toast.id, timer);
    });
    return () => {
      unsub();
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="ts-toast-host" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`ts-toast is-${toast.tone || "info"}`}
        >
          {toast.tone === "success" ? (
            <FaCheckCircle aria-hidden="true" />
          ) : toast.tone === "error" || toast.tone === "warn" ? (
            <FaExclamationTriangle aria-hidden="true" />
          ) : (
            <FaInfoCircle aria-hidden="true" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            className="ts-toast-close"
            aria-label={t("common.closeNotice")}
            onClick={() =>
              setToasts((prev) => prev.filter((item) => item.id !== toast.id))
            }
          >
            <FaTimes size={11} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
