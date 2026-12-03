import { FaTwitter } from "react-icons/fa";
import ComingSoonDownloader from "../ComingSoonDownloader/ComingSoonDownloader";

export default function TwitterDownloader() {
  return (
    <ComingSoonDownloader
      platformId="twitter"
      name="X (Twitter)"
      icon={FaTwitter}
      description="Trình tải video và GIF từ X (Twitter) đang được hoàn thiện. Hãy quay lại sau hoặc trải nghiệm ngay trình tải TikTok, Facebook và Instagram."
    />
  );
}
