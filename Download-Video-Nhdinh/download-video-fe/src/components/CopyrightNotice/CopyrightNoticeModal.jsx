import { useEffect, useRef } from "react";
import { FaCheckCircle, FaShieldAlt, FaTimes } from "react-icons/fa";
import { Link } from "react-router-dom";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { useI18n } from "../../i18n/I18nContext";
import "./CopyrightNoticeModal.scss";

export const COPYRIGHT_ACK_KEY = "nhdinh:copyright-ack:v1";

export function isCopyrightAcknowledged() {
  try {
    return window.sessionStorage.getItem(COPYRIGHT_ACK_KEY) === "1";
  } catch {
    return false;
  }
}

export function persistCopyrightAcknowledged() {
  try {
    window.sessionStorage.setItem(COPYRIGHT_ACK_KEY, "1");
  } catch {
    /* Storage may be blocked in private browsing; keep dismissal in memory. */
  }
}

export default function CopyrightNoticeModal({ open, onClose }) {
  const { dict, t } = useI18n();
  const modalRef = useRef(null);
  const acceptBtnRef = useRef(null);

  useFocusTrap(modalRef, open);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    acceptBtnRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const points =
    dict.copyrightModal?.points ||
    dict.guide?.notesList || [
      "Chỉ sử dụng công cụ để lưu trữ video cho mục đích cá nhân, học tập hoặc sao lưu nội dung của chính bạn.",
      "Tôn trọng quyền tác giả và điều khoản dịch vụ của từng nền tảng; không phát tán lại nội dung có bản quyền khi chưa được phép.",
      "Chỉ hỗ trợ video công khai; không hỗ trợ nội dung riêng tư, yêu cầu đăng nhập hoặc bảo vệ bản quyền (DRM).",
    ];

  return (
    <div
      className="ts-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="ts-surface ts-copyright-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ts-copyright-title"
        aria-describedby="ts-copyright-desc"
        tabIndex={-1}
      >
        <div className="ts-copyright-head">
          <div className="ts-copyright-title-wrap">
            <span className="ts-copyright-icon" aria-hidden="true">
              <FaShieldAlt size={16} />
            </span>
            <div>
              <span className="ts-copyright-eyebrow">
                {t("copyrightModal.eyebrow")}
              </span>
              <h2 id="ts-copyright-title">{t("copyrightModal.title")}</h2>
            </div>
          </div>

          <button
            type="button"
            className="ts-copyright-close"
            onClick={onClose}
            aria-label={t("copyrightModal.closeAria")}
          >
            <FaTimes size={14} aria-hidden="true" />
          </button>
        </div>

        <p id="ts-copyright-desc" className="ts-copyright-lead">
          {t("copyrightModal.lead")}
        </p>

        <ul className="ts-copyright-list">
          {points.map((text) => (
            <li key={text}>
              <FaCheckCircle size={14} aria-hidden="true" />
              <span>{text}</span>
            </li>
          ))}
        </ul>

        <div className="ts-copyright-actions">
          <button
            ref={acceptBtnRef}
            type="button"
            className="ts-btn ts-btn-lg ts-btn-accent ts-copyright-accept"
            onClick={onClose}
          >
            {t("copyrightModal.acceptBtn")}
          </button>
          <Link
            to="/guide#luu-y"
            className="ts-btn ts-btn-light ts-copyright-more"
            onClick={onClose}
          >
            {t("copyrightModal.moreLink")}
          </Link>
        </div>
      </div>
    </div>
  );
}
