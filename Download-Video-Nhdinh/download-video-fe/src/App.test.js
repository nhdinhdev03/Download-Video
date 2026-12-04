import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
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

  test("suggests 1-click switch when pasting a CapCut link on TikTok page", () => {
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
  });

  test("switches color palette via navbar palette menu", () => {
    window.localStorage.clear();
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));
    const shell = container.querySelector(".ts-shell");
    expect(shell).toHaveAttribute("data-palette", "aurora");

    fireEvent.click(screen.getByRole("button", { name: /Đổi bảng màu/i }));
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: /Ngọc lục bảo/i })
    );
    expect(shell).toHaveAttribute("data-palette", "emerald");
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
