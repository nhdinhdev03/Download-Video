import { FaArrowLeft, FaBookOpen } from "react-icons/fa";
import { Link } from "react-router-dom";
import { useI18n } from "../../i18n/I18nContext";
import "./NotFound.scss";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <div className="ts-wrap-narrow ts-notfound ts-fade-up">
      <div className="ts-surface ts-notfound-card">
        <div className="ts-notfound-slate-top">
          <span className="ts-chip ts-chip-error">{t("notFound.eyebrow")}</span>
          <span className="ts-notfound-code">HTTP 404</span>
        </div>

        <div className="ts-notfound-num" aria-hidden="true">
          404
        </div>

        <div className="studio-notfound-copy">
          <h1>{t("notFound.title")}</h1>
          <p className="ts-notfound-desc">{t("notFound.desc")}</p>

          <div className="ts-notfound-actions">
            <Link to="/" className="ts-btn ts-btn-lg ts-btn-accent">
              <FaArrowLeft size={13} aria-hidden="true" />
              <span>{t("notFound.goHome")}</span>
            </Link>
            <Link to="/guide" className="ts-btn ts-btn-lg ts-btn-light">
              <FaBookOpen size={13} aria-hidden="true" />
              <span>{t("notFound.viewGuide")}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
