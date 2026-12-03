import { FaArrowLeft, FaBookOpen } from "react-icons/fa";
import { Link } from "react-router-dom";
import "./NotFound.scss";

export default function NotFound() {
  return (
    <div className="ts-wrap-narrow ts-notfound ts-fade-up">
      <div className="ts-surface ts-notfound-card">
        <p className="ts-eyebrow">Lỗi 404</p>
        <h1>Trang này không tồn tại.</h1>
        <p className="ts-notfound-desc">
          Đường dẫn bạn vừa truy cập có thể đã thay đổi hoặc không còn khả dụng.
          Hãy quay lại trang chủ để tiếp tục tải video.
        </p>
        <div className="ts-notfound-actions">
          <Link to="/" className="ts-btn ts-btn-lg ts-btn-dark">
            <FaArrowLeft size={13} aria-hidden="true" />
            <span>Về trang chủ</span>
          </Link>
          <Link to="/guide" className="ts-btn ts-btn-lg ts-btn-light">
            <FaBookOpen size={13} aria-hidden="true" />
            <span>Xem hướng dẫn</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
