import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "../../App";
import { COPYRIGHT_ACK_KEY } from "../CopyrightNotice/CopyrightNoticeModal";
import { resetAnalyticsSessionForTests } from "../../utils/analytics";
import { resetHealthCacheForTests } from "../../utils/api";

function mockMatchMedia(matchingQueries = []) {
  const set = new Set(matchingQueries);
  return vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: set.has(query),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

describe("Premium Header, Mobile Navigation & SaaS Footer", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.sessionStorage.setItem(COPYRIGHT_ACK_KEY, "1");
    resetAnalyticsSessionForTests();
    resetHealthCacheForTests();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const urlStr = String(input);
      if (urlStr.includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ffmpeg: true }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("Desktop Header renders single desktop nav (no mobile drawer), supports Platforms & Tools dropdowns with keyboard Escape focus restore, and marks active platform route", async () => {
    window.history.pushState({}, "", "/download/youtube");
    const { container } = render(React.createElement(App));

    await screen.findByRole(
      "heading",
      { name: /Tải video YouTube/i },
      { timeout: 4000 }
    );

    // Desktop nav is mounted, mobile drawer & hamburger are NOT mounted
    expect(container.querySelector(".ts-nav-desktop")).toBeInTheDocument();
    expect(container.querySelector(".ts-menu-btn")).not.toBeInTheDocument();
    expect(container.querySelector(".ts-mobile-drawer")).not.toBeInTheDocument();

    // Platforms dropdown button highlights active on /download/youtube
    const platformsBtn = screen.getByRole("button", { name: /^Nền tảng$/i });
    expect(platformsBtn).toHaveClass("is-active");
    fireEvent.click(platformsBtn);

    const platformMenu = screen.getByRole("menu", { name: /^Nền tảng$/i });
    expect(platformMenu).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /TikTok/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Facebook/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Instagram/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /CapCut/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /YouTube/i })).toHaveAttribute(
      "aria-current",
      "page"
    );

    // Escape closes dropdown & restores focus to trigger button
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("menu", { name: /^Nền tảng$/i })
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(platformsBtn);

    // Tools dropdown opens real Performance panel
    const toolsBtn = screen.getByRole("button", { name: /^Công cụ$/i });
    fireEvent.click(toolsBtn);
    fireEvent.click(screen.getByRole("menuitem", { name: /Tối ưu hiệu năng/i }));
    expect(
      await screen.findByRole("region", { name: /^Hiệu năng$/i })
    ).toBeInTheDocument();
  });

  test("Mobile Navigation unmounts desktop nav, locks background scroll when open, expands accordions, and restores focus + scroll lock on Escape", async () => {
    mockMatchMedia(["(max-width: 960px)"]);
    const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", { value: 210, configurable: true });
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));

    await screen.findByRole("heading", { name: /Tải video về máy/i });

    // Desktop nav MUST NOT be rendered on mobile
    expect(container.querySelector(".ts-nav-desktop")).not.toBeInTheDocument();

    const menuBtn = screen.getByRole("button", { name: /Mở menu/i });
    fireEvent.click(menuBtn);

    const drawer = await screen.findByRole("dialog", { name: /Menu di động/i });
    expect(drawer).toBeInTheDocument();
    expect(document.body.style.position).toBe("fixed");
    expect(document.body.style.top).toBe("-210px");
    expect(document.body.style.overflow).toBe("hidden");

    // Expand Platforms accordion inside mobile drawer
    const accBtn = screen.getByRole("button", { name: /^Nền tảng$/i });
    expect(accBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(accBtn);
    expect(accBtn).toHaveAttribute("aria-expanded", "true");

    // Escape closes drawer, releases scroll lock, restores scrollY & focus to hamburger button
    scrollSpy.mockClear();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /Menu di động/i })
    ).not.toBeInTheDocument();
    expect(document.body.style.position).toBe("");
    expect(scrollSpy).toHaveBeenCalledWith(
      expect.objectContaining({ top: 210, behavior: "instant" })
    );
    expect(document.activeElement).toBe(menuBtn);
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });

  test("SaaS Footer renders 5 groups, real System Status from /api/health, Back To Top, Footer Language Selector, and Legal modal trigger", async () => {
    const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    window.history.pushState({}, "", "/");
    render(React.createElement(App));

    await screen.findByRole("heading", { name: /Tải video về máy/i });

    // Footer renders real System Status resolved from GET /api/health
    await waitFor(() => {
      expect(screen.getByText(/Hệ thống hoạt động/i)).toBeInTheDocument();
    });

    // Version badge & dynamic year
    expect(screen.getByText(/^v\d+\.\d+\.\d+$/i)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`© ${new Date().getFullYear()} Nhdinh Downloader`))
    ).toBeInTheDocument();

    // All 4 link column navigation landmarks exist
    expect(screen.getByRole("navigation", { name: /^Nền tảng$/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /^Tính năng$/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /^Hỗ trợ$/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /^Pháp lý$/i })).toBeInTheDocument();

    // Back To Top invokes window.scrollTo({ top: 0 })
    fireEvent.click(screen.getByRole("button", { name: /Cuộn về đầu trang/i }));
    expect(scrollSpy).toHaveBeenCalledWith(
      expect.objectContaining({ top: 0 })
    );

    // Legal -> Lưu ý bản quyền opens CopyrightNoticeModal
    fireEvent.click(screen.getByRole("button", { name: /Lưu ý bản quyền/i }));
    expect(
      await screen.findByRole("dialog", { name: /Lưu ý sử dụng & bản quyền/i })
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Tôi đã hiểu & tiếp tục/i })
    );

    // Footer Language Selector switches language without colliding with Header trigger
    fireEvent.click(screen.getByRole("button", { name: /Ngôn ngữ trang/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/i }));
    expect(document.documentElement.lang).toBe("en");
    expect(
      await screen.findByText(/System operational/i)
    ).toBeInTheDocument();
  });

  test("Footer System Status shows Degraded when backend lacks FFmpeg and Mobile Footer uses collapsible accordions", async () => {
    mockMatchMedia(["(max-width: 960px)", "(max-width: 680px)"]);
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      if (String(input).includes("/health")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, ffmpeg: false }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    window.history.pushState({}, "", "/");
    render(React.createElement(App));

    await waitFor(() => {
      expect(screen.getByText(/Chế độ hạn chế/i)).toBeInTheDocument();
    });

    // Mobile footer renders accordion triggers for each group
    const supportAcc = screen.getByRole("button", { name: /^Hỗ trợ$/i });
    expect(supportAcc).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(supportAcc);
    expect(supportAcc).toHaveAttribute("aria-expanded", "true");
  });
});
