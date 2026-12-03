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
  test("extracts URLs from share captions and validates all 3 platforms", () => {
    expect(
      extractUrl("Xem video này nhé https://www.facebook.com/share/r/abc123/")
    ).toBe("https://www.facebook.com/share/r/abc123/");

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
  test("renders homepage hero and 4 live platform tabs", () => {
    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    expect(
      screen.getByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /Mở trình tải TikTok/i }).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("tab")).toHaveLength(4);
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

  test("renders guide page with table of contents", () => {
    window.history.pushState({}, "", "/guide");
    render(React.createElement(App));
    expect(
      screen.getByRole("heading", {
        name: /Cách tải video về máy trong 3 bước/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Trên trang này/i)).toBeInTheDocument();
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
