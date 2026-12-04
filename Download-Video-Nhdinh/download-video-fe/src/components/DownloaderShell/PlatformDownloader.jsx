import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { PLATFORM_MAP } from "../../config/platforms";
import { useDownloader } from "../../hooks/useDownloader";
import { useServerHealth } from "../../hooks/useServerHealth";
import { useI18n } from "../../i18n/I18nContext";
import DownloaderShell from "./DownloaderShell";

export default function PlatformDownloader({ platformId }) {
  const navigate = useNavigate();
  const meta = PLATFORM_MAP[platformId];
  const { dict } = useI18n();
  const loc = dict.platforms?.[platformId] || {};
  const serverHealth = useServerHealth();
  const dl = useDownloader(platformId, {
    rule: meta.rule,
    onServerIssue: serverHealth.retry,
  });

  // Recent "Tải lại" routes through the exact same link validation & format preview flow
  const handleRedownload = useCallback(
    (item) => {
      if (item.platform === platformId) {
        dl.loadFromRecent(item.url);
        if (typeof dl.inputRef.current?.scrollIntoView === "function") {
          dl.inputRef.current.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }
        return;
      }
      navigate(`/download/${item.platform}?url=${encodeURIComponent(item.url)}`, {
        state: { recentUrl: item.url, nonce: Date.now() },
      });
    },
    [platformId, dl.loadFromRecent, dl.inputRef, navigate]
  );

  const handleClear = useCallback(() => {
    dl.reset("");
    dl.inputRef.current?.focus();
  }, [dl.reset, dl.inputRef]);

  const handlePreview = useCallback(() => {
    dl.loadPreview(dl.url);
  }, [dl.loadPreview, dl.url]);

  return (
    <DownloaderShell
      platformId={meta.id}
      platformName={meta.name}
      icon={meta.Icon}
      title={loc.title || meta.title}
      subtitle={loc.subtitle || meta.subtitle}
      placeholder={loc.placeholder || meta.placeholder}
      tip={loc.tip || meta.tip}
      rule={meta.rule}
      channelCode={meta.channelCode}
      specTag={meta.specTag}
      badge={loc.badge || meta.badge}
      serverHealth={serverHealth}
      url={dl.url}
      quality={dl.quality}
      onQualityChange={dl.setQuality}
      compatMode={dl.compatMode}
      onCompatModeChange={dl.setCompatMode}
      inputRef={dl.inputRef}
      busy={dl.busy}
      phase={dl.phase}
      pasteAck={dl.pasteAck}
      progressStore={dl.progressStore}
      announcement={dl.announcement}
      error={dl.error}
      errorInfo={dl.errorInfo}
      wrongPlatform={dl.wrongPlatform}
      notice={dl.notice}
      result={dl.result}
      preview={dl.preview}
      copied={dl.copied}
      onUrlChange={dl.handleUrlChange}
      onPasteText={dl.handlePasteText}
      onPaste={dl.paste}
      onClear={handleClear}
      onDownload={dl.download}
      onCancelDownload={dl.cancelDownload}
      onPreview={handlePreview}
      onRetry={dl.retryLastAction}
      onClearResultOnly={dl.clearResultOnly}
      onReset={handleClear}
      onCopy={dl.copy}
      onRedownload={handleRedownload}
    />
  );
}
