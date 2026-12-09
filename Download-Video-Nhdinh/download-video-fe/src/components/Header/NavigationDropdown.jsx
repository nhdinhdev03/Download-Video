import { useEffect, useId, useRef } from "react";
import { FaChevronDown } from "react-icons/fa";

/**
 * Accessible SaaS navigation dropdown with:
 * - Click toggle + keyboard navigation (Enter/Space/ArrowDown/ArrowUp/Home/End/Escape)
 * - Fine-pointer hover intent (never triggers sticky hover on touchscreens)
 * - GPU-only fade + translateY reveal
 */
export default function NavigationDropdown({
  label,
  isOpen,
  onOpenChange,
  isActive = false,
  align = "left",
  widthClass = "",
  children,
}) {
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const menuId = useId();

  const clearTimers = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!isOpen) return undefined;

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus?.();
      }
    };

    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [isOpen, onOpenChange]);

  const canHoverIntent = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches;

  const handleMouseEnter = () => {
    if (!canHoverIntent()) return;
    clearTimers();
    openTimerRef.current = setTimeout(() => onOpenChange(true), 100);
  };

  const handleMouseLeave = () => {
    if (!canHoverIntent()) return;
    clearTimers();
    closeTimerRef.current = setTimeout(() => onOpenChange(false), 180);
  };

  const focusMenuItem = (index) => {
    const items = Array.from(
      wrapRef.current?.querySelectorAll('[role="menuitem"]') || []
    );
    if (!items.length) return;
    const clamped = ((index % items.length) + items.length) % items.length;
    items[clamped]?.focus();
  };

  const handleTriggerKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        onOpenChange(true);
        requestAnimationFrame(() => focusMenuItem(0));
      } else {
        focusMenuItem(0);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) {
        onOpenChange(true);
        requestAnimationFrame(() => focusMenuItem(-1));
      } else {
        focusMenuItem(-1);
      }
    }
  };

  const handleMenuKeyDown = (e) => {
    const items = Array.from(
      wrapRef.current?.querySelectorAll('[role="menuitem"]') || []
    );
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusMenuItem(idx + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusMenuItem(idx - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusMenuItem(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusMenuItem(items.length - 1);
    }
  };

  return (
    <div
      ref={wrapRef}
      className="ts-nav-dd"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        ref={triggerRef}
        type="button"
        className={
          "ts-nav-item ts-nav-dd-trigger" +
          (isActive ? " is-active" : "") +
          (isOpen ? " is-open" : "")
        }
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => {
          clearTimers();
          onOpenChange(!isOpen);
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span>{label}</span>
        <FaChevronDown
          size={10}
          className="ts-nav-dd-caret"
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className={`ts-nav-dd-panel is-align-${align}${
            widthClass ? ` ${widthClass}` : ""
          }`}
          onKeyDown={handleMenuKeyDown}
        >
          {children}
        </div>
      )}
    </div>
  );
}
