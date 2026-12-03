import { FaCut } from "react-icons/fa";
import { useDownloader } from "../../hooks/useDownloader";
import DownloaderShell from "../DownloaderShell/DownloaderShell";

export default function CapcutDownloader() {
  const dl = useDownloader("capcut");

  return (
    <DownloaderShell
      platformId="capcut"
      platformName="CapCut"
      icon={FaCut}
      title="Tải video CapCut không logo"
      subtitle="Dán liên kết mẫu CapCut (capcut.com/tv2/, /t/ hoặc /template-detail/) để xem trước và tải video gốc sạch không dính watermark."
      placeholder="https://www.capcut.com/tv2/... hoặc /template-detail/..."
      tip="Mở mẫu CapCut → nhấn Chia sẻ → Sao chép liên kết rồi dán vào đây. Video tải về tự động tối ưu chuẩn H.264 phát mượt mọi thiết bị."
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
