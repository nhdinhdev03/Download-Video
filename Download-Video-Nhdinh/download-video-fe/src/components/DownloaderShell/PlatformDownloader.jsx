import { PLATFORM_MAP } from "../../config/platforms";
import { useDownloader } from "../../hooks/useDownloader";
import { useServerHealth } from "../../hooks/useServerHealth";
import { useI18n } from "../../i18n/I18nContext";
import DownloaderShell from "./DownloaderShell";

export default function PlatformDownloader({ platformId }) {
  const meta = PLATFORM_MAP[platformId];
  const { dict } = useI18n();
  const loc = dict.platforms?.[platformId] || {};
  const dl = useDownloader(platformId);
  const serverHealth = useServerHealth();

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
      error={dl.error}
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
      onReset={() => {
        dl.reset("");
        dl.inputRef.current?.focus();
      }}
      onCopy={dl.copy}
    />
  );
}
