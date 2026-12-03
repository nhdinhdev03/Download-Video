import { FaFacebook } from "react-icons/fa";
import { useDownloader } from "../../hooks/useDownloader";
import DownloaderShell from "../DownloaderShell/DownloaderShell";

export default function FacebookDownloader() {
  const dl = useDownloader("facebook");

  return (
    <DownloaderShell
      platformId="facebook"
      platformName="Facebook"
      icon={FaFacebook}
      title="Tải video Facebook"
      subtitle="Hỗ trợ Facebook Watch, Reels, bài đăng video công khai và link rút gọn fb.watch / share/r với tùy chọn HD & MP3."
      placeholder="https://www.facebook.com/watch?v=... hoặc https://fb.watch/..."
      tip="Chỉ hỗ trợ video công khai. Nhấn Chia sẻ → Sao chép liên kết trên Facebook rồi bấm Dán."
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
