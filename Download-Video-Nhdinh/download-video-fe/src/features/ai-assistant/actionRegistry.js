import {
  emitPlatformEvent,
  highlightElementById,
  showToast,
} from "../../shared/services/platformBus";

/**
 * Strict schema-validated AI Action Registry.
 * - Strictly allow-listed action types only (zero eval, zero arbitrary code execution).
 * - External/state-altering actions require explicit user click confirmation.
 */
export const ALLOWED_INTERACTIVE_ACTIONS = new Set([
  "OPEN_HOME",
  "OPEN_DEVELOPER_XRAY",
  "OPEN_HELP",
  "OPEN_FEEDBACK",
  "CHANGE_THEME",
  "CHANGE_LANGUAGE",
  "INCREASE_FONT_SIZE",
  "REDUCE_ANIMATIONS",
  "SCROLL_TO_SECTION",
  "HIGHLIGHT_COMPONENT",
  "START_GUIDED_TOUR",
  "EXPLAIN_ERROR",
  "SHOW_PERFORMANCE",
]);

export function sanitizeProposedActions(rawActions) {
  if (!Array.isArray(rawActions)) return [];
  const out = [];
  for (const item of rawActions) {
    if (!item || typeof item !== "object") continue;
    const type = String(item.type || "").trim();
    if (!ALLOWED_INTERACTIVE_ACTIONS.has(type)) continue;
    out.push({
      type,
      label: String(item.label || type).slice(0, 80),
      params:
        item.params && typeof item.params === "object" ? item.params : {},
      requiresConfirm: Boolean(item.requiresConfirm),
    });
    if (out.length >= 3) break;
  }
  return out;
}

export function executeValidatedAiAction(action, deps) {
  if (!action || !ALLOWED_INTERACTIVE_ACTIONS.has(action.type)) {
    return false;
  }
  const {
    navigate,
    setThemeMode,
    setLang,
    setPerfPreference,
    setFontScale,
    closeAssistant,
    t,
  } = deps;
  const tr = (key, vars, fallback) => {
    const val = typeof t === "function" ? t(key, vars) : null;
    return val && val !== key ? val : fallback;
  };
  const params = action.params || {};

  switch (action.type) {
    case "OPEN_HOME":
      navigate("/");
      closeAssistant?.({ restoreFocus: false });
      return true;

    case "OPEN_DEVELOPER_XRAY":
      emitPlatformEvent("xray:open", {
        tab: ["inspector", "architecture", "performance", "simulation"].includes(
          params.tab
        )
          ? params.tab
          : "architecture",
      });
      closeAssistant?.({ restoreFocus: false });
      showToast(tr("assistant.toasts.openedXRay", null, "Đã mở Developer X-Ray"), "info");
      return true;

    case "SHOW_PERFORMANCE":
      emitPlatformEvent("xray:open", { tab: "performance" });
      closeAssistant?.({ restoreFocus: false });
      showToast(tr("assistant.toasts.openedPerf", null, "Đã mở Performance Inspector"), "info");
      return true;

    case "OPEN_HELP":
      navigate("/guide");
      closeAssistant?.({ restoreFocus: false });
      return true;

    case "OPEN_FEEDBACK":
      closeAssistant?.({ restoreFocus: false });
      setTimeout(() => emitPlatformEvent("contact:open"), 120);
      return true;

    case "CHANGE_THEME": {
      const theme = ["light", "dark", "system"].includes(params.theme)
        ? params.theme
        : "dark";
      setThemeMode?.(theme);
      showToast(
        theme === "dark"
          ? tr("assistant.toasts.themeDark", null, "Đã chuyển sang Chế độ tối")
          : theme === "light"
          ? tr("assistant.toasts.themeLight", null, "Đã chuyển sang Chế độ sáng")
          : tr("assistant.toasts.themeSystem", null, "Đã chuyển sang giao diện theo hệ thống"),
        "success"
      );
      return true;
    }

    case "CHANGE_LANGUAGE": {
      const lang = ["vi", "en", "zh", "ja", "ko", "th", "id", "es"].includes(
        params.lang
      )
        ? params.lang
        : "vi";
      setLang?.(lang);
      showToast(
        tr("assistant.toasts.langChanged", { lang: lang.toUpperCase() }, `Đã chuyển ngôn ngữ (${lang.toUpperCase()})`),
        "success"
      );
      return true;
    }

    case "INCREASE_FONT_SIZE": {
      const scale = params.scale === "normal" ? "normal" : "large";
      setFontScale?.(scale);
      showToast(
        scale === "large"
          ? tr("assistant.toasts.fontLarge", null, "Đã bật cỡ chữ lớn (+12%)")
          : tr("assistant.toasts.fontNormal", null, "Đã khôi phục cỡ chữ mặc định"),
        "success"
      );
      return true;
    }

    case "REDUCE_ANIMATIONS": {
      const mode = ["auto", "high", "balanced", "lite"].includes(params.mode)
        ? params.mode
        : "lite";
      setPerfPreference?.(mode);
      showToast(
        tr("assistant.toasts.perfChanged", { mode: mode.toUpperCase() }, `Đã bật chế độ hiệu năng ${mode.toUpperCase()}`),
        "success"
      );
      return true;
    }

    case "SCROLL_TO_SECTION": {
      const id = String(params.sectionId || "").replace(/[^a-zA-Z0-9_-]/g, "");
      if (id) {
        highlightElementById(id);
        return true;
      }
      return false;
    }

    case "HIGHLIGHT_COMPONENT": {
      const targetId = String(params.targetId || "").replace(
        /[^a-zA-Z0-9_-]/g,
        ""
      );
      if (targetId) {
        highlightElementById(targetId);
        closeAssistant?.({ restoreFocus: false });
        return true;
      }
      return false;
    }

    case "START_GUIDED_TOUR":
      closeAssistant?.({ restoreFocus: false });
      setTimeout(() => emitPlatformEvent("tour:start"), 140);
      return true;

    case "EXPLAIN_ERROR":
      return true;

    default:
      return false;
  }
}
