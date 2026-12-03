import { FaTiktok } from "react-icons/fa";
import { useDownloader } from "../../hooks/useDownloader";
import DownloaderShell from "../DownloaderShell/DownloaderShell";

export default function TiktokDownloader() {
  const dl = useDownloader("tiktok");

  return (
    <DownloaderShell
      platformId="tiktok"
      platformName="TikTok"
      icon={FaTiktok}
      title="Tải video TikTok"
      subtitle="Dán liên kết từ tiktok.com, vt.tiktok.com hoặc vm.tiktok.com để xem trước, chọn chất lượng và tải tệp MP4/MP3."
      placeholder="https://www.tiktok.com/@.../video/... hoặc https://vt.tiktok.com/..."
      tip="Nhấn Chia sẻ → Sao chép liên kết trên ứng dụng TikTok rồi bấm Dán (tự lọc link ngay cả khi kèm chữ)."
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
