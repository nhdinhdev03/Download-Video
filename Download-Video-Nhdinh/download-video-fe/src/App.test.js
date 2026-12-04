import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "./App";
import { RECENT_STORAGE_KEY } from "./utils/recentHistory";
import {
  detectPlatform,
  extractUrl,
  isValidPlatformUrl,
} from "./utils/validateUrl";

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeMockEventSource() {
  const instances = [];
  class MockEventSource {
    constructor(url) {
      this.url = url;
      this.onmessage = null;
      this.onerror = null;
      this.closed = false;
      instances.push(this);
    }
    close() {
      this.closed = true;
    }
  }
  return { MockEventSource, instances };
}

describe("validateUrl helpers", () => {
  test("extracts URLs from share captions, trailing punctuation, and bare links", () => {
    expect(
      extractUrl("Xem video này nhé https://www.facebook.com/share/r/abc123/!")
    ).toBe("https://www.facebook.com/share/r/abc123/");
    expect(extractUrl("www.capcut.com/tv2/ZSsgNg1gc/")).toBe(
      "https://www.capcut.com/tv2/ZSsgNg1gc/"
    );
    expect(extractUrl("fb.watch/xyz987/).")).toBe("https://fb.watch/xyz987/");

    expect(detectPlatform("https://vt.tiktok.com/ZS12345/")).toBe("tiktok");
    expect(detectPlatform("https://fb.watch/xyz987/")).toBe("facebook");
    expect(detectPlatform("https://www.instagram.com/p/Cx92Kf8pLqR/")).toBe(
      "instagram"
    );
    expect(detectPlatform("https://instagr.am/reel/Cx92Kf8pLqR/")).toBe(
      "instagram"
    );
    expect(detectPlatform("https://www.capcut.com/tv2/ZSsgNg1gc/")).toBe(
      "capcut"
    );
    expect(detectPlatform("https://youtube.com/watch?v=jNQXAC9IVRw")).toBe(
      "youtube"
    );
    expect(detectPlatform("https://www.youtube.com/watch?v=aqz-KE-bpKQ")).toBe(
      "youtube"
    );
    expect(detectPlatform("https://m.youtube.com/watch?v=aqz-KE-bpKQ")).toBe(
      "youtube"
    );
    expect(detectPlatform("https://youtu.be/jNQXAC9IVRw")).toBe("youtube");
    expect(detectPlatform("https://www.youtube.com/shorts/abc123XYZ")).toBe(
      "youtube"
    );
    expect(detectPlatform("https://evil-youtube.com/watch?v=123")).toBeNull();
    expect(detectPlatform("https://www.youtube.com/")).toBeNull();
    expect(detectPlatform("https://example.com/foo")).toBeNull();

    expect(
      isValidPlatformUrl("youtube", "https://youtu.be/jNQXAC9IVRw")
    ).toBe(true);
    expect(
      isValidPlatformUrl("youtube", "https://www.youtube.com/")
    ).toBe(false);
    expect(
      isValidPlatformUrl("youtube", "https://sub.youtu.be/abc")
    ).toBe(false);

    expect(
      isValidPlatformUrl("facebook", "https://m.facebook.com/reel/123456")
    ).toBe(true);
    expect(
      isValidPlatformUrl("instagram", "https://www.instagram.com/reels/abc/")
    ).toBe(true);
    expect(
      isValidPlatformUrl("capcut", "https://www.capcut.com/tv2/ZSsgNg1gc/")
    ).toBe(true);
    expect(
      isValidPlatformUrl("tiktok", "https://www.facebook.com/watch?v=123")
    ).toBe(false);
  });
});

describe("Nhdinh Downloader UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("defaults to Vietnamese and Light mode even if legacy darkMode key exists", async () => {
    window.localStorage.setItem("theme:darkMode", "true");
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));
    const shell = container.querySelector(".ts-shell");

    expect(document.documentElement.lang).toBe("vi");
    expect(shell).not.toHaveClass("dark-mode");
    expect(
      await screen.findByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
  });

  test("renders homepage hero, live detection badge, and 4 platform tabs", async () => {
    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    expect(
      await screen.findByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /Mở trình tải TikTok/i }).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("tab")).toHaveLength(5);

    const input = screen.getByLabelText(/Dán liên kết video/i);
    fireEvent.change(input, {
      target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
    });
    const detectedBanner = screen.getByRole("status");
    expect(detectedBanner).toHaveTextContent(/Đã nhận diện:/i);
    expect(detectedBanner).toHaveTextContent(/CapCut \(Không logo\)/i);
  });

  test("switches lazy-loaded languages dynamically across pages (vi -> en -> ja -> vi)", async () => {
    window.history.pushState({}, "", "/");
    render(React.createElement(App));

    await screen.findByRole("heading", { name: /Tải video về máy/i });

    // Switch to English (lazy-loaded chunk)
    fireEvent.click(screen.getByRole("button", { name: /Đổi ngôn ngữ/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/i }));
    expect(document.documentElement.lang).toBe("en");
    expect(
      await screen.findByRole("heading", { name: /Download videos/i })
    ).toBeInTheDocument();

    // Switch to Japanese (lazy-loaded chunk)
    fireEvent.click(screen.getByRole("button", { name: /Change language/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /日本語/i }));
    expect(document.documentElement.lang).toBe("ja");
    expect(
      await screen.findByRole("heading", { name: /動画をそのまま/i })
    ).toBeInTheDocument();

    // Switch back to Vietnamese
    fireEvent.click(screen.getByRole("button", { name: /言語を変更/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Tiếng Việt/i }));
    expect(document.documentElement.lang).toBe("vi");
    expect(
      await screen.findByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
  });

  test("suggests 1-click switch when pasting a CapCut link on TikTok page (vi and en)", async () => {
    window.history.pushState({}, "", "/download/tiktok");
    render(React.createElement(App));

    const input = await screen.findByLabelText(/Liên kết video TikTok/i);
    fireEvent.change(input, {
      target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xem trước/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      /Đây là liên kết CapCut, không phải TikTok/i
    );
    expect(
      screen.getByRole("link", { name: /Chuyển sang trình tải CapCut/i })
    ).toHaveAttribute(
      "href",
      "/download/capcut?url=https%3A%2F%2Fwww.capcut.com%2Ftv2%2FZSsgNg1gc%2F"
    );

    // Switch to English and re-trigger validation
    fireEvent.click(screen.getByRole("button", { name: /Đổi ngôn ngữ/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/i }));
    await screen.findByRole("button", { name: /^Preview$/i });
    fireEvent.click(screen.getByRole("button", { name: /^Preview$/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /This is a CapCut link, not TikTok/i
    );
  });

  test("switches color palette and darkroom mode via masthead controls", async () => {
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));
    await screen.findByRole("heading", { name: /Tải video về máy/i });

    const shell = container.querySelector(".ts-shell");
    expect(shell).toHaveAttribute("data-palette", "vermilion");

    fireEvent.click(screen.getByRole("button", { name: /Đổi bảng màu/i }));
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: /Xanh màn hình/i })
    );
    expect(shell).toHaveAttribute("data-palette", "emerald");

    expect(shell).not.toHaveClass("dark-mode");
    fireEvent.click(
      screen.getByRole("button", { name: /Chuyển giao diện tối/i })
    );
    expect(shell).toHaveClass("dark-mode");
    fireEvent.click(
      screen.getByRole("button", { name: /Chuyển giao diện sáng/i })
    );
    expect(shell).not.toHaveClass("dark-mode");
  });

  test("renders guide page with table of contents and 4 platform sample switcher", async () => {
    window.history.pushState({}, "", "/guide");
    render(React.createElement(App));
    expect(
      await screen.findByRole("heading", {
        name: /Cách tải video về máy trong 3 bước/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Trên trang này/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "CapCut" }));
    expect(
      screen.getAllByText(/capcut\.com\/tv2\/ZSsgNg1gc/i).length
    ).toBeGreaterThan(0);
  });

  test("shows clear empty-URL and invalid-URL errors with actionable hints", async () => {
    window.history.pushState({}, "", "/download/tiktok");
    render(React.createElement(App));

    const input = await screen.findByLabelText(/Liên kết video TikTok/i);

    // Empty submit
    fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
    const emptyAlert = screen.getByRole("alert");
    expect(emptyAlert).toHaveTextContent(/Bạn chưa dán liên kết/i);

    // Invalid domain submit
    fireEvent.change(input, { target: { value: "https://example.com/foo" } });
    fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
    const invalidAlert = screen.getByRole("alert");
    expect(invalidAlert).toHaveTextContent(
      /Hãy nhập đúng liên kết video từ TikTok/i
    );
    expect(invalidAlert).toHaveTextContent(/tiktok\.com/i);
  });

  test("regression: paste A then paste B where A resolves/rejects late never overwrites B and download targets B", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    const urlA = "https://www.capcut.com/tv2/AAA111111/";
    const urlB = "https://www.capcut.com/tv2/BBB222222/";
    const deferredA = createDeferred();
    const deferredB = createDeferred();

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, h264Encoder: "h264_nvenc" }),
        });
      }
      if (urlStr.includes("/preview")) {
        const body = JSON.parse(init?.body || "{}");
        if (body.url === urlA) return deferredA.promise;
        if (body.url === urlB) return deferredB.promise;
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    try {
      window.history.pushState({}, "", "/download/capcut");
      render(React.createElement(App));
      const input = await screen.findByLabelText(/Liên kết video CapCut/i);

      // Paste A -> starts preview A immediately
      fireEvent.paste(input, {
        clipboardData: { getData: () => urlA },
      });
      expect(
        screen.getByText(/Đã nhận liên kết CapCut — đang lấy thông tin/i)
      ).toBeInTheDocument();

      // Paste B while A is still pending -> starts preview B
      fireEvent.paste(input, {
        clipboardData: { getData: () => urlB },
      });

      // Resolve B first
      await act(async () => {
        deferredB.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: "video-b",
              title: "Video B Mới Nhất",
              uploader: "CreatorB",
              thumbnail: "https://cdn.example.com/b.jpg",
              duration: 12,
              width: 720,
              height: 1280,
              qualities: [720],
              audioAvailable: true,
              webpageUrl: urlB,
            }),
        });
      });

      expect(
        await screen.findByRole("heading", { name: /Video B Mới Nhất/i })
      ).toBeInTheDocument();

      // Now stale response A arrives AFTER B -> MUST be completely ignored
      await act(async () => {
        deferredA.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: "video-a",
              title: "Video A Cũ Đã Bị Hủy",
              uploader: "CreatorA",
              thumbnail: "https://cdn.example.com/a.jpg",
              duration: 30,
              width: 1280,
              height: 720,
              qualities: [1080],
              audioAvailable: true,
              webpageUrl: urlA,
            }),
        });
      });

      expect(
        screen.getByRole("heading", { name: /Video B Mới Nhất/i })
      ).toBeInTheDocument();
      expect(screen.queryByText(/Video A Cũ/i)).not.toBeInTheDocument();

      // Clicking Download must strictly target B
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(1);
      expect(instances[0].url).toContain(encodeURIComponent(urlB));
      expect(instances[0].url).not.toContain(encodeURIComponent(urlA));
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("prevents duplicate downloads on rapid clicks, keeps input editable, and stops waiting truthfully", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    try {
      window.history.pushState({}, "", "/download/capcut");
      render(React.createElement(App));
      const input = await screen.findByLabelText(/Liên kết video CapCut/i);

      fireEvent.change(input, {
        target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
      });

      const dlBtn = screen.getByRole("button", { name: /^Tải video$/i });
      // Rapid triple click must create ONLY 1 EventSource
      fireEvent.click(dlBtn);
      fireEvent.click(dlBtn);
      fireEvent.click(dlBtn);
      expect(instances).toHaveLength(1);

      // URL input must remain editable while downloading
      expect(input).not.toHaveAttribute("readonly");
      expect(input).not.toBeDisabled();

      // Clicking "Ngừng chờ" stops waiting in UI truthfully and closes EventSource
      fireEvent.click(screen.getByRole("button", { name: /Ngừng chờ/i }));
      expect(instances[0].closed).toBe(true);
      expect(
        screen.getByText(/Đã ngừng chờ tải ở giao diện/i)
      ).toBeInTheDocument();

      // Editing URL during an active download cancels old stream immediately
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(2);
      fireEvent.change(input, {
        target: { value: "https://www.capcut.com/tv2/NEWVIDEO99/" },
      });
      expect(instances[1].closed).toBe(true);
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("screen reader aria-live region announces milestones without spamming percentage ticks", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    try {
      window.history.pushState({}, "", "/download/capcut");
      const { container } = render(React.createElement(App));
      const input = await screen.findByLabelText(/Liên kết video CapCut/i);

      fireEvent.change(input, {
        target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(1);

      const liveRegion = container.querySelector(
        '.ts-dl-card [aria-live="polite"]'
      );
      expect(liveRegion).toBeTruthy();

      // Fire multiple SSE percentage ticks
      act(() => {
        for (const pct of [12, 34, 58, 86]) {
          instances[0].onmessage({
            data: JSON.stringify({
              type: "progress",
              percent: pct,
              speed: "4.2 MiB/s",
              eta: "00:03",
            }),
          });
        }
      });

      // Live region MUST NOT announce percentage ticks
      expect(liveRegion.textContent).not.toMatch(/12%|34%|58%|86%/);

      // Visual progressbar reflects latest value
      await waitFor(() => {
        const bar = screen.getByRole("progressbar");
        expect(bar).toHaveAttribute("aria-valuenow", "86");
      });

      // Terminal completion milestone IS announced
      act(() => {
        instances[0].onmessage({
          data: JSON.stringify({
            type: "done",
            id: "abc999",
            filename: "Done.mp4",
            size: 1024 * 1024 * 3,
            downloadUrl: "/api/files/abc999",
          }),
        });
      });

      expect(liveRegion.textContent).toMatch(/Tệp đã sẵn sàng/i);
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("formats labels cleanly from real metadata, skips single-option selector, and handles broken thumbnail", async () => {
    let callCount = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true }),
        });
      }
      callCount += 1;
      if (callCount === 1) {
        // Multi-option video with audio + estimated size
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: "v1",
              title: "Trend 4k QUALITI",
              thumbnail: "https://cdn.example.com/broken.jpg",
              duration: 19,
              width: 1280,
              height: 720,
              filesize: 19200000,
              qualities: [720],
              audioAvailable: true,
              webpageUrl: "https://www.capcut.com/tv2/ZSsgNg1gc/",
            }),
        });
      }
      // Single-option video (no audio, 1 resolution) -> must skip radiogroup
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            id: "v2",
            title: "Silent Clip",
            thumbnail: "",
            duration: 5,
            width: 720,
            height: 1280,
            qualities: [720],
            audioAvailable: false,
            webpageUrl: "https://www.capcut.com/tv2/SILENT01/",
          }),
      });
    });

    window.history.pushState({}, "", "/download/capcut");
    render(React.createElement(App));
    const input = await screen.findByLabelText(/Liên kết video CapCut/i);

    fireEvent.paste(input, {
      clipboardData: {
        getData: () => "https://www.capcut.com/tv2/ZSsgNg1gc/",
      },
    });

    expect(
      await screen.findByRole("radio", { name: /MP4 · 720p · Có âm thanh/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: /MP3 · Chỉ âm thanh/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/ước tính/i)).toBeInTheDocument();

    // Simulate broken cover image -> falls back cleanly without losing title or CTA
    const img = screen.getByAltText(/Trend 4k QUALITI/i);
    fireEvent.error(img);
    expect(screen.queryByAltText(/Trend 4k QUALITI/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Tải video$/i })
    ).toBeInTheDocument();

    // Now paste single-format silent video -> radiogroup selector is skipped
    fireEvent.paste(input, {
      clipboardData: {
        getData: () => "https://www.capcut.com/tv2/SILENT01/",
      },
    });
    expect(
      await screen.findByRole("heading", { name: /Silent Clip/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByText(/MP4 · 720p/i)).toBeInTheDocument();
  });

  test("records recent downloads only on SSE done, persists reload, routes Tải lại through validation/preview flow, and survives blocked storage", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    const previewCalls = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true }),
        });
      }
      if (urlStr.includes("/preview")) {
        const body = JSON.parse(init?.body || "{}");
        previewCalls.push(body.url);
        return Promise.resolve({
          ok: false,
          json: () => Promise.resolve({ error: "Video tạm thời không truy cập được." }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText, readText: vi.fn().mockResolvedValue("") },
      configurable: true,
    });

    try {
      window.localStorage.setItem("theme:palette", "cobalt");
      window.history.pushState({}, "", "/download/capcut");
      const { unmount } = render(React.createElement(App));

      expect(
        await screen.findByRole("heading", {
          name: /Gần đây trên thiết bị này/i,
        })
      ).toBeInTheDocument();
      expect(screen.getByText(/Chưa có video gần đây/i)).toBeInTheDocument();

      // Failed download does NOT add an entry
      const input = screen.getByLabelText(/Liên kết video CapCut/i);
      fireEvent.change(input, {
        target: { value: "https://www.capcut.com/tv2/FAIL0001/" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(1);
      act(() => {
        instances[0].onmessage({
          data: JSON.stringify({
            type: "error",
            message: "Video không tồn tại.",
          }),
        });
      });
      expect(screen.getByText(/Chưa có video gần đây/i)).toBeInTheDocument();

      // Successful SSE done adds entry with shortened URL fallback
      fireEvent.change(input, {
        target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(2);
      act(() => {
        instances[1].onmessage({
          data: JSON.stringify({
            type: "done",
            id: "abc123",
            filename: "Trend.mp4",
            size: 1024 * 1024 * 5,
            downloadUrl: "/api/files/abc123",
          }),
        });
      });

      expect(
        screen.queryByText(/Chưa có video gần đây/i)
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(/capcut\.com\/tv2\/ZSsgNg1gc\//i)
      ).toBeInTheDocument();

      // Copy link copies full original URL
      const copyButtons = screen.getAllByRole("button", {
        name: /Sao chép link/i,
      });
      await act(async () => {
        fireEvent.click(copyButtons[copyButtons.length - 1]);
      });
      expect(writeText).toHaveBeenCalledWith(
        "https://www.capcut.com/tv2/ZSsgNg1gc/"
      );
      expect(screen.getByText(/Đã sao chép/i)).toBeInTheDocument();

      // Persists across reload
      unmount();
      render(React.createElement(App));
      expect(
        await screen.findByText(/capcut\.com\/tv2\/ZSsgNg1gc\//i)
      ).toBeInTheDocument();

      // Re-download ("Tải lại") routes through validation/preview flow using original source URL and keeps item even if backend fails
      fireEvent.click(screen.getByRole("button", { name: /^Tải lại$/i }));
      await waitFor(() => {
        expect(previewCalls).toContain("https://www.capcut.com/tv2/ZSsgNg1gc/");
      });
      expect(
        screen.getByText(/capcut\.com\/tv2\/ZSsgNg1gc\//i)
      ).toBeInTheDocument();

      // Clear All requires confirmation and preserves other localStorage keys
      fireEvent.click(screen.getByRole("button", { name: /Xóa toàn bộ/i }));
      fireEvent.click(screen.getByRole("button", { name: /Xác nhận xóa/i }));
      expect(screen.getByText(/Chưa có video gần đây/i)).toBeInTheDocument();
      expect(window.localStorage.getItem(RECENT_STORAGE_KEY)).toBeNull();
      expect(window.localStorage.getItem("theme:palette")).toBe("cobalt");

      // Blocked localStorage must NOT break main download completion
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("SecurityError");
      });
      const input2 = screen.getByLabelText(/Liên kết video CapCut/i);
      fireEvent.change(input2, {
        target: { value: "https://www.capcut.com/tv2/STILLWORKS1/" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      act(() => {
        instances[2].onmessage({
          data: JSON.stringify({
            type: "done",
            id: "xyz789",
            filename: "StillWorks.mp4",
            size: 2048,
            downloadUrl: "/api/files/xyz789",
          }),
        });
      });
      expect(screen.getByText(/StillWorks\.mp4/i)).toBeInTheDocument();
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("YouTube downloader calls dedicated /api/youtube endpoints, never displays higher resolution than source, and warns when FFmpeg is missing", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    const previewUrls = [];
    let previewIndex = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ytDlp: "2026.11.23", ffmpeg: false }),
        });
      }
      if (urlStr.includes("/api/youtube/preview")) {
        const body = JSON.parse(init?.body || "{}");
        previewUrls.push(body.url);
        previewIndex += 1;
        if (previewIndex === 1) {
          // 240p source: MUST NOT display 720p or 1080p
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                platform: "youtube",
                id: "jNQXAC9IVRw",
                title: "Me at the zoo",
                uploader: "jawed",
                thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
                duration: 19,
                width: 320,
                height: 240,
                fps: 15,
                qualities: [240, 144],
                audioAvailable: true,
                webpageUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              platform: "youtube",
              id: "aqz-KE-bpKQ",
              title: "Big Buck Bunny 60fps 4K",
              uploader: "Blender",
              thumbnail: "https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg",
              duration: 635,
              width: 3840,
              height: 2160,
              fps: 60,
              qualities: [2160, 1440, 1080, 720, 480],
              audioAvailable: true,
              webpageUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    try {
      window.history.pushState({}, "", "/download/youtube");
      render(React.createElement(App));

      const input = await screen.findByLabelText(/Liên kết video YouTube/i);
      // Missing FFmpeg banner is visible when /api/health reports ffmpeg: false
      expect(
        await screen.findByText(/Máy chủ chưa cài FFmpeg/i)
      ).toBeInTheDocument();

      // Paste 240p YouTube link
      fireEvent.paste(input, {
        clipboardData: { getData: () => "https://youtu.be/jNQXAC9IVRw" },
      });
      expect(
        await screen.findByRole("heading", { name: /Me at the zoo/i })
      ).toBeInTheDocument();
      expect(previewUrls).toContain("https://youtu.be/jNQXAC9IVRw");
      expect(
        screen.getByRole("radio", { name: /Chất lượng gốc · 240p · Có âm thanh/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("radio", { name: /MP4 · 144p · Có âm thanh/i })
      ).toBeInTheDocument();
      expect(screen.queryByRole("radio", { name: /720p|1080p/i })).not.toBeInTheDocument();

      // Paste 4K YouTube link -> shows real 4K 60fps + lower options
      fireEvent.paste(input, {
        clipboardData: {
          getData: () => "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        },
      });
      expect(
        await screen.findByRole("radio", {
          name: /Chất lượng gốc · 2160p \(4K\) · 60fps · Có âm thanh/i,
        })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("radio", { name: /MP4 · 1080p · 60fps · Có âm thanh/i })
      ).toBeInTheDocument();

      // Clicking download targets dedicated /api/youtube/download/stream
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(1);
      expect(instances[0].url).toContain("/api/youtube/download/stream");
      expect(instances[0].url).toContain("quality=best");
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("YouTube 8K HDR shows 4320p (8K), HDR/codec chips, compatibility mode toggle, and playback hints", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              ok: true,
              ytDlp: "2026.11.23",
              ffmpeg: true,
              h264Encoder: "h264_nvenc",
              hevcEncoder: "hevc_nvenc",
            }),
        });
      }
      if (urlStr.includes("/api/youtube/preview")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              platform: "youtube",
              id: "RVm2Debv_Ic",
              title: "[8K60P HDR] 8K Anime Sample",
              uploader: "4K60P HDR Anime",
              thumbnail: "https://i.ytimg.com/vi/RVm2Debv_Ic/maxresdefault.jpg",
              duration: 68,
              width: 7680,
              height: 4320,
              fps: 60,
              filesize: 475927389,
              vcodec: "av1",
              hdr: true,
              qualities: [4320, 2160, 1080],
              qualityDetails: [
                { height: 4320, fps: 60, vcodec: "av1", hdr: true, filesize: 475927389 },
                { height: 2160, fps: 60, vcodec: "vp9", hdr: false, filesize: 238241740 },
                { height: 1080, fps: 60, vcodec: "h264", hdr: false, filesize: 53472320 },
              ],
              audioAvailable: true,
              webpageUrl: "https://www.youtube.com/watch?v=RVm2Debv_Ic",
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    try {
      window.history.pushState({}, "", "/download/youtube");
      render(React.createElement(App));

      const input = await screen.findByLabelText(/Liên kết video YouTube/i);
      expect(await screen.findByText(/GPU H\.264\/HEVC/i)).toBeInTheDocument();

      fireEvent.paste(input, {
        clipboardData: {
          getData: () => "https://www.youtube.com/watch?v=RVm2Debv_Ic",
        },
      });

      expect(
        await screen.findByRole("radio", {
          name: /Chất lượng gốc · 4320p \(8K\) · 60fps · Có âm thanh/i,
        })
      ).toBeInTheDocument();
      expect(screen.getByText("HDR")).toBeInTheDocument();
      expect(screen.getByText("AV1")).toBeInTheDocument();

      // Switch to 1080p -> active codec chip updates to H.264
      fireEvent.click(
        screen.getByRole("radio", { name: /MP4 · 1080p · 60fps · Có âm thanh/i })
      );
      expect(screen.getByText("H.264")).toBeInTheDocument();

      // Default compatibility mode sends compat=compatible
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(1);
      expect(instances[0].url).toContain("compat=compatible");

      act(() => {
        instances[0].onmessage({
          data: JSON.stringify({
            type: "done",
            id: "yt4k01",
            filename: "Anime_4K.mp4",
            size: 400 * 1024 * 1024,
            downloadUrl: "/api/files/yt4k01",
            codec: "h264",
            transcoded: true,
          }),
        });
      });
      expect(
        screen.getByText(/Đã tối ưu bằng GPU sang chuẩn H\.264/i)
      ).toBeInTheDocument();

      // Switch to "Giữ nguyên gốc" -> sends compat=original & shows AV1 playback tip
      fireEvent.click(
        screen.getByRole("button", { name: /Đổi định dạng/i })
      );
      fireEvent.click(
        screen.getByRole("radio", { name: /Giữ nguyên gốc \(AV1\/VP9\/HDR\)/i })
      );
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(2);
      expect(instances[1].url).toContain("compat=original");

      act(() => {
        instances[1].onmessage({
          data: JSON.stringify({
            type: "done",
            id: "yt8k02",
            filename: "Anime_8K.mp4",
            size: 454 * 1024 * 1024,
            downloadUrl: "/api/files/yt8k02",
            codec: "av1",
            transcoded: false,
          }),
        });
      });
      expect(
        screen.getByText(/Tệp dùng mã hóa AV1/i)
      ).toBeInTheDocument();
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("renders custom 404 page for unknown routes", async () => {
    window.history.pushState({}, "", "/khong-ton-tai");
    render(React.createElement(App));
    expect(
      await screen.findByRole("heading", { name: /Trang này không tồn tại/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Về trang chủ/i })
    ).toBeInTheDocument();
  });
});
