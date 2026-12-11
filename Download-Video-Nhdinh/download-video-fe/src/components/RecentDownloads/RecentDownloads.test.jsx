import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import { addRecentItem, RECENT_STORAGE_KEY } from "../../utils/recentHistory";
import CopyrightNoticeModal from "../CopyrightNotice/CopyrightNoticeModal";
import ErrorBoundary from "../ErrorBoundary/ErrorBoundary";
import RecentDownloads from "./RecentDownloads";

function wrap(ui) {
  return (
    <I18nProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </I18nProvider>
  );
}

describe("RecentDownloads upgraded UX, ErrorBoundary & Focus Trap", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("supports thumbnails with fallback, date groups, search, platform filters, and Undo after delete & clear", () => {
    const now = Date.now();
    const twoDaysAgo = now - 2 * 24 * 60 * 60 * 1000;

    addRecentItem({
      url: "https://youtu.be/jNQXAC9IVRw",
      platform: "youtube",
      title: "8K Nature Sample",
      thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
      readyAt: now,
    });
    addRecentItem({
      url: "https://www.tiktok.com/@creator/video/777",
      platform: "tiktok",
      title: "Street Food Vlog",
      readyAt: twoDaysAgo,
    });

    render(wrap(<RecentDownloads />));

    // Date group headings
    expect(screen.getByText("Hôm nay")).toBeInTheDocument();
    expect(screen.getByText("7 ngày qua")).toBeInTheDocument();

    // Thumbnail renders and falls back cleanly on error
    const thumb = screen.getByAltText("8K Nature Sample");
    expect(thumb).toHaveAttribute(
      "src",
      expect.stringContaining("/thumbnail?url=")
    );
    fireEvent.error(thumb);
    expect(screen.queryByAltText("8K Nature Sample")).not.toBeInTheDocument();

    // Platform filter pills
    const ytFilter = screen.getByRole("button", { name: /YouTube/i });
    fireEvent.click(ytFilter);
    expect(screen.getByText("8K Nature Sample")).toBeInTheDocument();
    expect(screen.queryByText("Street Food Vlog")).not.toBeInTheDocument();

    // Reset to All
    fireEvent.click(screen.getByRole("button", { name: /Tất cả/i }));
    expect(screen.getByText("Street Food Vlog")).toBeInTheDocument();

    // Search input + no matches + clear filters
    const search = screen.getByPlaceholderText(/Tìm theo tiêu đề hoặc liên kết/i);
    fireEvent.change(search, { target: { value: "does-not-exist" } });
    expect(
      screen.getByText(/Không tìm thấy video phù hợp/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Xóa bộ lọc/i }));
    expect(screen.getByText("8K Nature Sample")).toBeInTheDocument();

    // Single delete -> Undo restores item
    fireEvent.click(
      screen.getByRole("button", { name: /Xóa 8K Nature Sample/i })
    );
    expect(screen.queryByText("8K Nature Sample")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Hoàn tác/i }));
    expect(screen.getByText("8K Nature Sample")).toBeInTheDocument();

    // Clear all -> Confirm -> Undo restores all items
    fireEvent.click(screen.getByRole("button", { name: /Xóa toàn bộ/i }));
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận xóa/i }));
    expect(screen.getByText(/Chưa có video gần đây/i)).toBeInTheDocument();
    expect(window.localStorage.getItem(RECENT_STORAGE_KEY)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Hoàn tác/i }));
    expect(screen.getByText("8K Nature Sample")).toBeInTheDocument();
    expect(screen.getByText("Street Food Vlog")).toBeInTheDocument();
  });

  test("ErrorBoundary catches runtime crash and recovers cleanly", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let shouldCrash = true;
    function UnstableChild() {
      if (shouldCrash) throw new Error("Simulated render crash");
      return <div>Recovered Content</div>;
    }

    render(
      wrap(
        <ErrorBoundary>
          <UnstableChild />
        </ErrorBoundary>
      )
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /Không thể tải khu vực này/i
    );

    shouldCrash = false;
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/i }));
    expect(screen.getByText("Recovered Content")).toBeInTheDocument();
    spy.mockRestore();
  });

  test("CopyrightNoticeModal traps Tab / Shift+Tab focus within the dialog", () => {
    const onClose = vi.fn();
    render(wrap(<CopyrightNoticeModal open onClose={onClose} />));

    const closeBtn = screen.getByRole("button", {
      name: /Đóng/i,
    });
    const moreLink = screen.getByRole("link", {
      name: /Xem chi tiết/i,
    });

    // Focus last focusable element -> pressing Tab wraps to first focusable element
    moreLink.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    // Focus first focusable element -> pressing Shift+Tab wraps to last focusable element
    closeBtn.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(moreLink);
  });
});
