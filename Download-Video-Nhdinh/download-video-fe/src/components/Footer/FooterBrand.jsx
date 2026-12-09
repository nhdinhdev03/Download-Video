import {
  FaCommentDots,
  FaDownload,
  FaEnvelope,
  FaFacebookMessenger,
  FaGithub,
  FaPaperPlane,
} from "react-icons/fa";
import { Link } from "react-router-dom";
import { AUTHOR_INFO, FOOTER_SOCIAL_LINKS } from "../../config/navigation";
import { useI18n } from "../../i18n/I18nContext";

const SOCIAL_ICONS = {
  github: FaGithub,
  email: FaEnvelope,
  zalo: FaCommentDots,
  facebook: FaFacebookMessenger,
  telegram: FaPaperPlane,
};

export default function FooterBrand() {
  const { t } = useI18n();

  return (
    <div className="ts-foot-brand-col">
      <Link className="ts-brand" to="/" aria-label="Nhdinh Downloader">
        <span className="ts-brand-mark" aria-hidden="true">
          <FaDownload />
        </span>
        <span className="ts-brand-text">
          <span className="ts-brand-name">Nhdinh</span>
          <span className="ts-brand-tag">STUDIO</span>
        </span>
      </Link>

      <p className="ts-foot-tagline">{t("footer.desc")}</p>

      <p className="ts-foot-author">
        <span>{t("footer.builtBy")}</span>{" "}
        {AUTHOR_INFO.repoUrl ? (
          <a
            href={AUTHOR_INFO.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {AUTHOR_INFO.name} ({AUTHOR_INFO.handle})
          </a>
        ) : (
          <strong>
            {AUTHOR_INFO.name} ({AUTHOR_INFO.handle})
          </strong>
        )}
      </p>

      {FOOTER_SOCIAL_LINKS.length > 0 && (
        <div
          className="ts-foot-socials"
          aria-label={t("footer.socialAria")}
        >
          {FOOTER_SOCIAL_LINKS.map((item) => {
            const Icon = SOCIAL_ICONS[item.id] || FaGithub;
            return (
              <a
                key={item.id}
                href={item.href}
                target={item.external ? "_blank" : undefined}
                rel={item.external ? "noopener noreferrer" : undefined}
                className="ts-foot-social-btn"
                aria-label={item.label}
                title={item.label}
              >
                <Icon size={15} aria-hidden="true" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
