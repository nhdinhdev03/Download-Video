import { FaInstagram } from "react-icons/fa";
import { useDownloader } from "../../hooks/useDownloader";
import DownloaderShell from "../DownloaderShell/DownloaderShell";

export default function InstagramDownloader() {
  const dl = useDownloader("instagram");

  return (
    <DownloaderShell
      platformId="instagram"
      platformName="Instagram"
      icon={FaInstagram}
      title="Tải video Instagram"
      subtitle="Hỗ trợ Instagram Reels, bài đăng video (/p/, /reel/, /reels/) và link rút gọn instagr.am chất lượng cao."
      placeholder="https://www.instagram.com/reel/... hoặc /p/..."
      tip="Hỗ trợ video và Reels công khai từ instagram.com hoặc instagr.am."
      url={dl.url}
      quality={dl.quality}
      onQualityChange={dl.setQuality}
      inputRef={dl.inputRef}
      busy={dl.busy}
      phase={dl.phase}
      stageLabel={dl.stageLabel}
      progress={dl.progress}
      speed={dl.speed}
      eta={dl.eta}
      error={dl.error}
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
