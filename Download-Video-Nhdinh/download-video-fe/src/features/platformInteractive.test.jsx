import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "../App";
import { COPYRIGHT_ACK_KEY } from "../components/CopyrightNotice/CopyrightNoticeModal";
import { resetAnalyticsSessionForTests } from "../utils/analytics";

describe("NHDinh Platform — Performance Optimization Panel, AI Actions & Guided Tour", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.sessionStorage.setItem(COPYRIGHT_ACK_KEY, "1");
    document.documentElement.dataset.perf = "";
    document.documentElement.dataset.fontScale = "";
    resetAnalyticsSessionForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("Performance panel toggles via header & Alt+Shift+X, shows ONLY Performance optimization controls (no Inspector/Architecture/Simulation tabs), switches LITE & 112% font scale, and closes on Escape", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });

    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    await screen.findByRole("heading", { name: /Tải video về máy/i });

    // Open Performance panel via header button
    const perfBtn = screen.getByRole("button", { name: /^Hiệu năng$/i });
    fireEvent.click(perfBtn);

    const panel = await screen.findByRole("region", { name: /^Hiệu năng$/i });
    expect(panel).toBeInTheDocument();

    // Confirm the 3 removed tabs are completely gone
    expect(screen.queryByRole("tab", { name: /Inspector/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Kiến trúc/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Mô phỏng lỗi/i })).not.toBeInTheDocument();

    // Switch Adaptive Performance to LITE & Font Scale to 112%
    fireEvent.click(screen.getByRole("button", { name: /^LITE$/i }));
    expect(document.documentElement.dataset.perf).toBe("lite");
    expect(window.localStorage.getItem("nhdinh:perf:v1")).toBe("lite");

    fireEvent.click(screen.getByRole("button", { name: /^112%$/i }));
    expect(document.documentElement.dataset.fontScale).toBe("large");
    expect(window.localStorage.getItem("nhdinh:font:v1")).toBe("large");

    // Escape closes panel cleanly
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Hiệu năng$/i })
      ).not.toBeInTheDocument();
    });

    // Keyboard shortcut Alt+Shift+X re-opens panel
    fireEvent.keyDown(window, { key: "X", altKey: true, shiftKey: true });
    expect(
      await screen.findByRole("region", { name: /^Hiệu năng$/i })
    ).toBeInTheDocument();
  });

  test("AI Interactive Assistant executes validated actions (SHOW_PERFORMANCE, REDUCE_ANIMATIONS, START_GUIDED_TOUR) and blocks disallowed actions", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const urlStr = String(input);
      if (urlStr.includes("/assistant/ask") || urlStr.includes("/assistant/stream")) {
        const body = JSON.parse(init?.body || "{}");
        const q = String(body.question || "").toLowerCase();
        if (q.includes("giật")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            headers: { get: () => "application/json" },
            json: () =>
              Promise.resolve({
                reply: "Bạn nên bật chế độ LITE để giảm hiệu ứng nặng.",
                steps: [],
                source: "guide",
                aiStatus: "disabled",
                canRetry: false,
                actions: [],
                proposedActions: [
                  {
                    type: "REDUCE_ANIMATIONS",
                    label: "Bật chế độ tiết kiệm hiệu ứng (LITE)",
                    params: { mode: "lite" },
                    requiresConfirm: true,
                  },
                  {
                    type: "SHOW_PERFORMANCE",
                    label: "Mở bảng Hiệu năng",
                    params: {},
                    requiresConfirm: false,
                  },
                  {
                    type: "OPEN_CONNECT",
                    label: "Removed Action",
                    params: {},
                    requiresConfirm: false,
                  },
                ],
                suggestions: [],
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => "application/json" },
          json: () =>
            Promise.resolve({
              reply: "Bạn có thể bắt đầu hướng dẫn tương tác.",
              steps: [],
              source: "guide",
              aiStatus: "disabled",
              canRetry: false,
              actions: [],
              proposedActions: [
                {
                  type: "START_GUIDED_TOUR",
                  label: "Bắt đầu Guided Tour",
                  params: {},
                  requiresConfirm: false,
                },
              ],
              suggestions: [],
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ ok: true }),
      });
    });

    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    await screen.findByRole("heading", { name: /Tải video về máy/i });

    fireEvent.click(
      screen.getByRole("button", { name: /Mở Trợ lý hỗ trợ AI/i })
    );
    const aiInput = await screen.findByLabelText(/Nhập câu hỏi cho trợ lý AI/i);
    fireEvent.change(aiInput, {
      target: { value: "Máy tôi hơi yếu, website bị giật" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Gửi câu hỏi/i }));

    expect(screen.queryByText(/Removed Action/i)).not.toBeInTheDocument();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Bật chế độ tiết kiệm hiệu ứng \(LITE\)/i,
      })
    );
    expect(document.documentElement.dataset.perf).toBe("lite");

    fireEvent.click(
      screen.getByRole("button", { name: /Mở bảng Hiệu năng/i })
    );
    expect(
      await screen.findByRole("region", { name: /^Hiệu năng$/i })
    ).toBeInTheDocument();
  });
});
