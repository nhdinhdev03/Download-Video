import { Component } from "react";
import { FaExclamationTriangle, FaHome, FaRedo } from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";
import "./ErrorBoundary.scss";

class ErrorBoundaryCore extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    // Keep error handling self-contained without exposing sensitive traces to UI.
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.error("[ErrorBoundary]", error);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign("/");
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { labels } = this.props;
    return (
      <section className="ts-wrap ts-error-boundary" role="alert">
        <div className="ts-surface ts-error-boundary-card">
          <div className="ts-error-boundary-icon" aria-hidden="true">
            <FaExclamationTriangle size={20} />
          </div>
          <span className="ts-error-boundary-eyebrow">{labels.eyebrow}</span>
          <h1>{labels.title}</h1>
          <p>{labels.description}</p>
          <div className="ts-error-boundary-actions">
            <button
              type="button"
              className="ts-btn ts-btn-lg ts-btn-accent"
              onClick={this.handleReload}
            >
              <FaRedo size={13} aria-hidden="true" />
              <span>{labels.reloadBtn}</span>
            </button>
            <button
              type="button"
              className="ts-btn ts-btn-lg ts-btn-light"
              onClick={this.handleRetry}
            >
              <span>{labels.retryBtn}</span>
            </button>
            <button
              type="button"
              className="ts-btn ts-btn-lg ts-btn-ghost"
              onClick={this.handleGoHome}
            >
              <FaHome size={13} aria-hidden="true" />
              <span>{labels.homeBtn}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }
}

export default function ErrorBoundary({ children }) {
  const { t } = useI18n();
  const labels = {
    eyebrow: t("errorBoundary.eyebrow"),
    title: t("errorBoundary.title"),
    description: t("errorBoundary.description"),
    reloadBtn: t("errorBoundary.reloadBtn"),
    retryBtn: t("errorBoundary.retryBtn"),
    homeBtn: t("errorBoundary.homeBtn"),
  };

  return <ErrorBoundaryCore labels={labels}>{children}</ErrorBoundaryCore>;
}
