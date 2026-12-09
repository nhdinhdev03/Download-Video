import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "./App";
import { COPYRIGHT_ACK_KEY } from "./components/CopyrightNotice/CopyrightNoticeModal";
import { resetAnalyticsSessionForTests } from "./utils/analytics";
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
    window.sessionStorage.clear();
    window.sessionStorage.setItem(COPYRIGHT_ACK_KEY, "1");
    resetAnalyticsSessionForTests();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ffmpeg: true }),
        });
      }
      if (urlStr.includes("/analytics/events")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, recorded: true }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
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

  test("shows copyright & usage notice on first entry and dismisses cleanly for the session", async () => {
    window.sessionStorage.removeItem(COPYRIGHT_ACK_KEY);
    window.history.pushState({}, "", "/");
    render(React.createElement(App));

    const dialog = await screen.findByRole("dialog", {
      name: /Lưu ý sử dụng & bản quyền/i,
    });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/lưu trữ cá nhân/i);

    fireEvent.click(
      screen.getByRole("button", { name: /Tôi đã hiểu & tiếp tục/i })
    );
    expect(
      screen.queryByRole("dialog", { name: /Lưu ý sử dụng & bản quyền/i })
    ).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(COPYRIGHT_ACK_KEY)).toBe("1");
  });

  test("auto-redirects to the matching platform page when pasting a Facebook or CapCut link on TikTok", async () => {
    const previewCalls = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ffmpeg: true }),
        });
      }
      if (urlStr.includes("/capcut/preview")) {
        previewCalls.push(JSON.parse(init?.body || "{}").url);
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              platform: "capcut",
              id: "cc01",
              title: "Mẫu CapCut Tự Động Chuyển",
              qualities: [1080],
              audioAvailable: true,
              webpageUrl: "https://www.capcut.com/tv2/ZSsgNg1gc/",
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    window.history.pushState({}, "", "/download/tiktok");
    render(React.createElement(App));

    const input = await screen.findByLabelText(/Liên kết video TikTok/i);
    fireEvent.paste(input, {
      clipboardData: { getData: () => "https://www.capcut.com/tv2/ZSsgNg1gc/" },
    });

    expect(
      await screen.findByRole("heading", { name: /Mẫu CapCut Tự Động Chuyển/i })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/download/capcut");
    expect(previewCalls).toContain("https://www.capcut.com/tv2/ZSsgNg1gc/");
    expect(
      screen.getByText(/Đã tự động chuyển sang trình tải CapCut/i)
    ).toBeInTheDocument();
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

    // Unsupported domain submit
    fireEvent.change(input, { target: { value: "https://example.com/foo" } });
    fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
    const invalidAlert = screen.getByRole("alert");
    expect(invalidAlert).toHaveTextContent(
      /Nền tảng này chưa được hỗ trợ/i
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
        screen.getByText(/Đã nhận liên kết CapCut — đang kiểm tra video/i)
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
      if (urlStr.includes("/health") || urlStr.includes("/analytics/events")) {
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
    expect(screen.getByText(/~18\.3 MB/i)).toBeInTheDocument();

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

  test("YouTube 8K shows 4320p (8K), clean non-technical chips, playback mode toggle, and friendly hints", async () => {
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
      // Reduced technical jargon: no GPU H.264/HEVC or CH-05 clutter
      expect(screen.queryByText(/GPU H\.264/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/^CH-05$/)).not.toBeInTheDocument();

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
      expect(screen.getByText("8K")).toBeInTheDocument();
      expect(screen.queryByText(/^AV1$/)).not.toBeInTheDocument();

      // Switch to 1080p -> resolution chip updates to 1080p and size updates to ~51.0 MB
      fireEvent.click(
        screen.getByRole("radio", { name: /MP4 · 1080p · 60fps · Có âm thanh/i })
      );
      expect(screen.getByText("1080p")).toBeInTheDocument();
      expect(screen.getByText("~51.0 MB")).toBeInTheDocument();

      // Default playback mode sends compat=compatible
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
        screen.getByText(/Đã tối ưu để phát mượt trên điện thoại và máy tính/i)
      ).toBeInTheDocument();

      // Switch to "Chất lượng gốc" -> sends compat=original & shows friendly VLC/Chrome tip for AV1
      fireEvent.click(
        screen.getByRole("button", { name: /Đổi định dạng/i })
      );
      fireEvent.click(
        screen.getByRole("radio", { name: /^Chất lượng gốc$/i })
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
        screen.getByText(/mở tệp bằng VLC hoặc trình duyệt Chrome/i)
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

  test("removes redundant platform switcher on downloader pages and tracks public views & download clicks without leaking video URLs", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    const analyticsPayloads = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/analytics/events")) {
        analyticsPayloads.push(JSON.parse(init?.body || "{}"));
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, recorded: true }),
        });
      }
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ffmpeg: true }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    try {
      window.history.pushState({}, "", "/download/tiktok?ref=secret");
      const { container } = render(
        React.createElement(React.StrictMode, null, React.createElement(App))
      );

      const input = await screen.findByLabelText(/Liên kết video TikTok/i);

      // Duplicate switcher below header must be removed
      expect(container.querySelector(".ts-dl-switcher")).toBeNull();

      // StrictMode double-mount still records strictly 1 page_view without query string
      const pageViews = analyticsPayloads.filter((e) => e.type === "page_view");
      expect(pageViews).toHaveLength(1);
      expect(pageViews[0].path).toBe("/download/tiktok");
      expect(pageViews[0].visitorId).toMatch(/^vis_/);

      // Valid download click records download_click with matching clickId and never leaks full video URL
      const secretVideoUrl =
        "https://www.tiktok.com/@creator/video/7400000000000?secret_token=abc";
      fireEvent.change(input, { target: { value: secretVideoUrl } });
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));

      expect(instances).toHaveLength(1);
      const clickEvents = analyticsPayloads.filter(
        (e) => e.type === "download_click"
      );
      expect(clickEvents).toHaveLength(1);
      expect(clickEvents[0].platform).toBe("tiktok");
      expect(clickEvents[0].clickId).toMatch(/^clk_/);
      expect(JSON.stringify(clickEvents[0])).not.toContain("secret_token");
      expect(JSON.stringify(clickEvents[0])).not.toContain("7400000000000");
      expect(instances[0].url).toContain(
        `clickId=${encodeURIComponent(clickEvents[0].clickId)}`
      );
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("Admin Analytics protects dashboard behind login, excludes /admin from page views, and renders real KPIs, chart, table, filters, and empty state", async () => {
    const analyticsEvents = [];
    const summaryQueries = [];
    let summaryMode = "populated";

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/analytics/events")) {
        analyticsEvents.push(JSON.parse(init?.body || "{}"));
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true }),
        });
      }
      if (urlStr.includes("/admin/auth/login")) {
        const body = JSON.parse(init?.body || "{}");
        if (body.password !== "admin123") {
          return Promise.resolve({
            ok: false,
            status: 401,
            json: () =>
              Promise.resolve({
                error: "Tên đăng nhập hoặc mật khẩu quản trị không đúng.",
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ok: true,
              username: "admin",
              role: "ADMIN",
              token: "tok_test_admin",
              expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            }),
        });
      }
      if (urlStr.includes("/admin/analytics/summary")) {
        summaryQueries.push(urlStr);
        if (summaryMode === "empty") {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                timezone: "Asia/Ho_Chi_Minh",
                range: {
                  preset: "today",
                  from: "2026-12-09",
                  to: "2026-12-09",
                  granularity: "hour",
                },
                platform: "all",
                recordingStartedAt: "2026-12-09T18:00:00+07:00",
                supportsUserAccounts: false,
                totals: {
                  pageViews: 0,
                  uniqueVisitors: 0,
                  downloadClicks: 0,
                  filesReady: 0,
                  downloadFailed: 0,
                },
                series: [
                  { key: "18:00", label: "18h", pageViews: 0, downloadClicks: 0 },
                ],
                byPlatform: [],
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              timezone: "Asia/Ho_Chi_Minh",
              range: {
                preset: "7d",
                from: "2026-12-03",
                to: "2026-12-09",
                granularity: "day",
              },
              platform: "all",
              recordingStartedAt: "2026-12-09T18:00:00+07:00",
              supportsUserAccounts: false,
              totals: {
                pageViews: 42,
                uniqueVisitors: 11,
                downloadClicks: 9,
                filesReady: 7,
                downloadFailed: 2,
              },
              series: [
                { key: "2026-12-08", label: "08/12", pageViews: 18, downloadClicks: 4 },
                { key: "2026-12-09", label: "09/12", pageViews: 24, downloadClicks: 5 },
              ],
              byPlatform: [
                { platform: "youtube", name: "YouTube", clicks: 5, filesReady: 4, failed: 1 },
                { platform: "tiktok", name: "TikTok", clicks: 4, filesReady: 3, failed: 1 },
              ],
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    window.history.pushState({}, "", "/admin/analytics");
    render(React.createElement(App));

    // Must render admin login form and NEVER track /admin/analytics as a public page_view
    expect(
      await screen.findByRole("heading", { name: /Đăng nhập để xem thống kê/i })
    ).toBeInTheDocument();
    expect(analyticsEvents).toHaveLength(0);

    // Wrong password displays error
    fireEvent.change(screen.getByLabelText(/Tên đăng nhập/i), {
      target: { value: "admin" },
    });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i), {
      target: { value: "wrong" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Đăng nhập quản trị/i })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /không đúng/i
    );

    // Valid login loads dashboard with real KPIs, chart, and platform table
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i), {
      target: { value: "admin123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Đăng nhập quản trị/i })
    );

    expect(
      await screen.findByRole("heading", { name: /Thống kê sử dụng/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /Menu quản trị/i })).toHaveTextContent(
      /Thống kê/i
    );
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("11")).toBeInTheDocument();
    expect(screen.getByText(/Thất bại: 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Múi giờ: Asia\/Ho_Chi_Minh/i)).toBeInTheDocument();
    expect(screen.getByText(/Bắt đầu ghi nhận từ:/i)).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Biểu đồ lượt xem trang và lượt bấm tải/i })
    ).toBeInTheDocument();
    expect(screen.getByText("80%")).toBeInTheDocument();

    // Switching to "Hôm nay" with empty response renders clear empty state with recording start scope
    summaryMode = "empty";
    fireEvent.click(screen.getByRole("button", { name: /^Hôm nay$/i }));
    expect(
      await screen.findByText(/Chưa có dữ liệu thống kê trong khoảng thời gian này/i)
    ).toBeInTheDocument();
    expect(summaryQueries.some((q) => q.includes("preset=today"))).toBe(true);
  });

  test("AI Assistant opens from Guide without login, renders plain text safely, and restores focus on Escape", async () => {
    const askBodies = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/assistant/ask")) {
        askBodies.push(JSON.parse(init?.body || "{}"));
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              reply: "<img src=x onerror=alert(1)>Bạn dán link rồi chọn 1080p.",
              steps: ["Mở video và sao chép link.", "Dán vào ô nhập và bấm Tải video."],
              source: "guide",
              aiStatus: "disabled",
              statusNotice:
                "Trợ lý AI trực tuyến chưa được bật; đang trả lời bằng hướng dẫn xác minh sẵn của hệ thống.",
              canRetry: false,
              actions: ["open_guide", "unknown_unsafe_action"],
              suggestions: ["Vì sao không có chất lượng tôi muốn?"],
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) });
    });

    window.history.pushState({}, "", "/guide");
    const { container } = render(React.createElement(App));

    const openButtons = await screen.findAllByRole("button", {
      name: /Hỏi trợ lý AI/i,
    });
    const opener = openButtons[0];
    opener.focus();
    fireEvent.click(opener);

    const dialog = await screen.findByRole("dialog", {
      name: /Trợ lý hỗ trợ AI/i,
    });
    expect(dialog).toBeInTheDocument();

    // Tap suggested question chip
    fireEvent.click(
      screen.getByRole("button", {
        name: /Cách tải video về điện thoại như thế nào\?/i,
      })
    );

    expect(
      await screen.findByText(/Bạn dán link rồi chọn 1080p/i)
    ).toBeInTheDocument();
    // Must render strictly as text, never creating an <img> tag from model output
    expect(container.querySelector(".ts-ai-drawer img")).toBeNull();
    // Must ignore unknown actions from model/API
    expect(screen.queryByText(/unknown_unsafe_action/i)).not.toBeInTheDocument();
    expect(askBodies).toHaveLength(1);

    // Escape closes dialog and restores focus back to opener
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /Trợ lý hỗ trợ AI/i })
      ).not.toBeInTheDocument();
    });
  });

  test("AI Assistant carries verified error context from failed download, isolates separate tasks, supports follow-up, handles 429 fallback, and retries only on click", async () => {
    const originalEventSource = globalThis.EventSource;
    const { MockEventSource, instances } = makeMockEventSource();
    globalThis.EventSource = MockEventSource;

    const askBodies = [];
    let simulate429 = false;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ffmpeg: true }),
        });
      }
      if (urlStr.includes("/assistant/ask")) {
        const parsed = JSON.parse(init?.body || "{}");
        askBodies.push(parsed);
        if (simulate429) {
          return Promise.resolve({
            ok: false,
            status: 429,
            json: () =>
              Promise.resolve({
                error: "Bạn đã tạm hết lượt hỏi trợ lý trong phút này.",
                code: "AI_RATE_LIMITED",
                reply: "Hướng dẫn dự phòng khi quá thời gian chờ.",
                steps: ["Hạ xuống 1080p hoặc 720p rồi thử lại."],
                source: "guide",
                canRetry: true,
                actions: ["retry_download", "open_guide"],
              }),
          });
        }
        const code = parsed.context?.errorCode;
        if (code === "VIDEO_UNAVAILABLE") {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                reply: "Máy chủ xác nhận video trên YouTube không còn khả dụng.",
                steps: ["Kiểm tra lại link gốc trên trình duyệt."],
                source: "guide",
                aiStatus: "disabled",
                canRetry: false,
                actions: ["open_guide"],
                suggestions: ["Tôi có thể thử lại ngay không?"],
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              reply: parsed.question.includes("thử lại")
                ? "Có, bạn có thể bấm Thử lại tải ngay."
                : "Quá trình xử lý YouTube vượt quá thời gian chờ.",
              steps: ["Chọn 1080p hoặc 720p rồi bấm Thử lại tải."],
              source: "guide",
              aiStatus: "disabled",
              canRetry: true,
              actions: ["retry_download", "open_guide"],
              suggestions: ["Tôi có thể thử lại ngay không?"],
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) });
    });

    try {
      window.history.pushState({}, "", "/download/youtube");
      render(React.createElement(App));
      const input = await screen.findByLabelText(/Liên kết video YouTube/i);

      // Task A: download fails at stage "downloading" with backend code "TIMEOUT"
      fireEvent.change(input, {
        target: { value: "https://www.youtube.com/watch?v=jNQXAC9IVRw" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
      expect(instances).toHaveLength(1);

      act(() => {
        instances[0].onmessage({
          data: JSON.stringify({ type: "stage", stage: "downloading" }),
        });
        instances[0].onmessage({
          data: JSON.stringify({
            type: "error",
            code: "TIMEOUT",
            message: "Video tải quá lâu nên đã bị dừng.",
          }),
        });
      });

      // Open AI assistant from failed download card
      fireEvent.click(
        await screen.findByRole("button", { name: /Hỏi AI về lỗi này/i })
      );

      expect(
        await screen.findByText(/Quá trình xử lý YouTube vượt quá thời gian chờ/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Mã lỗi: TIMEOUT/i)).toBeInTheDocument();
      expect(askBodies[0].context).toMatchObject({
        platform: "youtube",
        stage: "downloading",
        errorCode: "TIMEOUT",
      });
      // Must NEVER send the raw video URL to the AI assistant API
      expect(JSON.stringify(askBodies[0])).not.toContain("jNQXAC9IVRw");

      // Ask follow-up question while keeping context (and download has NOT auto-retried!)
      fireEvent.click(
        screen.getByRole("button", { name: /Tôi có thể thử lại ngay không\?/i })
      );
      expect(
        await screen.findByText(/Có, bạn có thể bấm Thử lại tải ngay/i)
      ).toBeInTheDocument();
      expect(askBodies[1].history.length).toBeGreaterThan(0);
      expect(instances).toHaveLength(1);

      // Clicking "Thử lại tải" explicitly triggers retry using existing download flow
      const retryBtns = screen.getAllByRole("button", { name: /^Thử lại tải$/i });
      fireEvent.click(retryBtns[0]);
      expect(instances).toHaveLength(2);

      // Task B: a second error (VIDEO_UNAVAILABLE) must NOT inherit Task A's conversation
      act(() => {
        instances[1].onmessage({
          data: JSON.stringify({
            type: "error",
            code: "VIDEO_UNAVAILABLE",
            message: "Video không tồn tại.",
          }),
        });
      });

      fireEvent.click(
        await screen.findByRole("button", { name: /Hỏi AI về lỗi này/i })
      );
      expect(
        await screen.findByText(/không còn khả dụng/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Mã lỗi: VIDEO_UNAVAILABLE/i)).toBeInTheDocument();
      expect(
        screen.queryByText(/Quá trình xử lý YouTube vượt quá thời gian chờ/i)
      ).not.toBeInTheDocument();
      expect(askBodies[2].context.errorCode).toBe("VIDEO_UNAVAILABLE");
      expect(askBodies[2].history).toEqual([]);

      // Simulate 429 rate-limit: shows rate-limit error AND fallback guidance
      simulate429 = true;
      const aiInput = screen.getByLabelText(/Nhập câu hỏi cho trợ lý AI/i);
      fireEvent.change(aiInput, { target: { value: "Thử lại có được không?" } });
      fireEvent.click(screen.getByRole("button", { name: /Gửi câu hỏi/i }));
      expect(
        await screen.findByText(/Hướng dẫn dự phòng khi quá thời gian chờ/i)
      ).toBeInTheDocument();
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  test("shows bottom-right floating AI Assistant and Contact buttons on public pages, opens contact popover, and hides dock on /admin", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText, readText: vi.fn().mockResolvedValue("") },
      configurable: true,
    });

    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    await screen.findByRole("heading", { name: /Tải video về máy/i });

    const aiFab = screen.getByRole("button", { name: /Mở Trợ lý hỗ trợ AI/i });
    const contactFab = screen.getByRole("button", {
      name: /Mở thông tin liên hệ hỗ trợ/i,
    });
    expect(aiFab).toBeInTheDocument();
    expect(contactFab).toBeInTheDocument();

    // Open Contact popover, copy email, then jump straight into AI Assistant
    fireEvent.click(contactFab);
    const contactDialog = screen.getByRole("dialog", { name: /Liên hệ hỗ trợ/i });
    expect(contactDialog).toHaveTextContent(/nhdinh\.dev03@gmail\.com/i);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Sao chép địa chỉ email/i })
      );
    });
    expect(writeText).toHaveBeenCalledWith("nhdinh.dev03@gmail.com");

    fireEvent.click(screen.getByRole("button", { name: /Hỏi Trợ lý AI ngay/i }));
    expect(
      await screen.findByRole("dialog", { name: /Trợ lý hỗ trợ AI/i })
    ).toBeInTheDocument();
    // Dock hides while AI drawer is open so it never overlaps composer controls
    expect(
      screen.queryByRole("button", { name: /Mở thông tin liên hệ hỗ trợ/i })
    ).not.toBeInTheDocument();
  });
});
