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

  function handleRedownload(item) {
    if (item.platform === platformId) {
      dl.download("best", item.url);
      if (typeof dl.inputRef.current?.scrollIntoView === "function") {
        dl.inputRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
      return;
    }
    navigate(`/download/${item.platform}`, {
      state: { autoDownloadUrl: item.url, nonce: Date.now() },
    });
  }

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
      inputRef={dl.inputRef}
      busy={dl.busy}
      phase={dl.phase}
      stage={dl.stage}
      stageLabel={dl.stageLabel}
      progress={dl.progress}
      speed={dl.speed}
      eta={dl.eta}
      elapsedSec={dl.elapsedSec}
      error={dl.error}
      errorInfo={dl.errorInfo}
      wrongPlatform={dl.wrongPlatform}
      notice={dl.notice}
      result={dl.result}
      preview={dl.preview}
      copied={dl.copied}
      onUrlChange={dl.reset}
      onPaste={dl.paste}
      onClear={() => {
        dl.reset("");
        dl.inputRef.current?.focus();
      }}
      onDownload={dl.download}
      onCancelDownload={dl.cancelDownload}
      onPreview={() => dl.loadPreview(dl.url)}
      onRetry={dl.retryLastAction}
      onClearResultOnly={dl.clearResultOnly}
      onReset={() => {
        dl.reset("");
        dl.inputRef.current?.focus();
      }}
      onCopy={dl.copy}
      onRedownload={handleRedownload}
    />
  );
}
