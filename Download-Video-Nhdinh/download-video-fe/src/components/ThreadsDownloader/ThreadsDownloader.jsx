import { FaAt } from "react-icons/fa";
import ComingSoonDownloader from "../ComingSoonDownloader/ComingSoonDownloader";

export default function ThreadsDownloader() {
  return (
    <ComingSoonDownloader
      platformId="threads"
      name="Threads"
      icon={FaAt}
      description="Trình tải video từ Threads đang được tích hợp vào hệ thống. Trong lúc chờ đợi, bạn có thể tải video từ TikTok, Facebook và Instagram Reels."
    />
  );
}
