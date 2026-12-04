import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "./App";
import {
  detectPlatform,
  extractUrl,
  isValidPlatformUrl,
} from "./utils/validateUrl";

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
    expect(detectPlatform("https://example.com/foo")).toBeNull();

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

  test("defaults to Vietnamese and Light mode even if legacy darkMode key exists", () => {
    window.localStorage.setItem("theme:darkMode", "true");
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));
    const shell = container.querySelector(".ts-shell");

    expect(document.documentElement.lang).toBe("vi");
    expect(shell).not.toHaveClass("dark-mode");
    expect(
      screen.getByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
  });

  test("renders homepage hero, live detection badge, and 4 platform tabs", () => {
    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    expect(
      screen.getByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /Mở trình tải TikTok/i }).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("tab")).toHaveLength(4);

    const input = screen.getByLabelText(/Dán liên kết video/i);
    fireEvent.change(input, {
      target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
    });
    const detectedBanner = screen.getByRole("status");
    expect(detectedBanner).toHaveTextContent(/Đã nhận diện:/i);
    expect(detectedBanner).toHaveTextContent(/CapCut \(Không logo\)/i);
  });

  test("switches languages dynamically across pages (vi -> en -> ja -> vi)", () => {
    window.history.pushState({}, "", "/");
    render(React.createElement(App));

    // Switch to English
    fireEvent.click(screen.getByRole("button", { name: /Đổi ngôn ngữ/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/i }));
    expect(document.documentElement.lang).toBe("en");
    expect(
      screen.getByRole("heading", { name: /Download videos/i })
    ).toBeInTheDocument();

    // Switch to Japanese
    fireEvent.click(screen.getByRole("button", { name: /Change language/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /日本語/i }));
    expect(document.documentElement.lang).toBe("ja");
    expect(
      screen.getByRole("heading", { name: /動画をそのまま/i })
    ).toBeInTheDocument();

    // Switch back to Vietnamese
    fireEvent.click(screen.getByRole("button", { name: /言語を変更/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Tiếng Việt/i }));
    expect(document.documentElement.lang).toBe("vi");
    expect(
      screen.getByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
  });

  test("suggests 1-click switch when pasting a CapCut link on TikTok page (vi and en)", () => {
    window.history.pushState({}, "", "/download/tiktok");
    render(React.createElement(App));

    const input = screen.getByLabelText(/Liên kết video TikTok/i);
    fireEvent.change(input, {
      target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xem trước/i }));

    expect(
      screen.getByText(/Đây là liên kết CapCut, không phải TikTok/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Chuyển sang trình tải CapCut/i })
    ).toHaveAttribute(
      "href",
      "/download/capcut?url=https%3A%2F%2Fwww.capcut.com%2Ftv2%2FZSsgNg1gc%2F"
    );

    // Switch to English and re-trigger validation
    fireEvent.click(screen.getByRole("button", { name: /Đổi ngôn ngữ/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Preview$/i }));
    expect(
      screen.getByText(/This is a CapCut link, not TikTok/i)
    ).toBeInTheDocument();
  });

  test("switches color palette and darkroom mode via masthead controls", () => {
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));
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

  test("renders guide page with table of contents and 4 platform sample switcher", () => {
    window.history.pushState({}, "", "/guide");
    render(React.createElement(App));
    expect(
      screen.getByRole("heading", {
        name: /Cách tải video về máy trong 3 bước/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Trên trang này/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "CapCut" }));
    expect(
      screen.getAllByText(/capcut\.com\/tv2\/ZSsgNg1gc/i).length
    ).toBeGreaterThan(0);
  });

  test("shows clear empty-URL and invalid-URL errors with actionable hints", () => {
    window.history.pushState({}, "", "/download/tiktok");
    render(React.createElement(App));

    // Empty submit
    fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
    const emptyAlert = screen.getByRole("alert");
    expect(emptyAlert).toHaveTextContent(/Bạn chưa dán liên kết/i);

    // Invalid domain submit
    const input = screen.getByLabelText(/Liên kết video TikTok/i);
    fireEvent.change(input, { target: { value: "https://example.com/foo" } });
    fireEvent.click(screen.getByRole("button", { name: /^Tải video$/i }));
    const invalidAlert = screen.getByRole("alert");
    expect(invalidAlert).toHaveTextContent(
      /Hãy nhập đúng liên kết video từ TikTok/i
    );
    expect(invalidAlert).toHaveTextContent(/tiktok\.com/i);
  });

  test("shows live inline switch banner before submit and inline preview progress with Cancel", () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => new Promise(() => {}));

    window.history.pushState({}, "", "/download/tiktok");
    render(React.createElement(App));

    const input = screen.getByLabelText(/Liên kết video TikTok/i);
    // Live wrong-platform detection before submit
    fireEvent.change(input, {
      target: { value: "https://www.capcut.com/tv2/ZSsgNg1gc/" },
    });
    expect(
      screen.getByRole("link", { name: /Chuyển sang trình tải CapCut/i })
    ).toBeInTheDocument();

    // Valid TikTok link -> live ready badge -> preview loading activity bar -> cancel
    fireEvent.change(input, {
      target: { value: "https://www.tiktok.com/@creator/video/7392018472910293" },
    });
    expect(screen.getByText(/Link TikTok hợp lệ/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Xem trước/i }));
    expect(
      screen.getByText(/Đang phân tích liên kết TikTok/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Hủy$/i }));
    expect(screen.getByText(/Đã hủy lượt tải/i)).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalled();
  });

  test("renders custom 404 page for unknown routes", () => {
    window.history.pushState({}, "", "/khong-ton-tai");
    render(React.createElement(App));
    expect(
      screen.getByRole("heading", { name: /Trang này không tồn tại/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Về trang chủ/i })
    ).toBeInTheDocument();
  });
});
