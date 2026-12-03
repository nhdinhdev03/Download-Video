import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import App from "./App";

describe("Nhdinh Downloader UI", () => {
  test("renders homepage hero and platform links", () => {
    window.history.pushState({}, "", "/");
    render(React.createElement(App));
    expect(
      screen.getByRole("heading", { name: /Tải video về máy/i })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /Mở trình tải TikTok/i }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("tablist", { name: /Xem trước các nền tảng/i })
    ).toBeInTheDocument();
  });

  test("switches color palette via navbar palette menu", () => {
    window.localStorage.clear();
    window.history.pushState({}, "", "/");
    const { container } = render(React.createElement(App));
    const shell = container.querySelector(".ts-shell");
    expect(shell).toHaveAttribute("data-palette", "aurora");

    const trigger = screen.getByRole("button", { name: /Đổi bảng màu/i });
    fireEvent.click(trigger);

    const emeraldOption = screen.getByRole("menuitemradio", {
      name: /Ngọc lục bảo/i,
    });
    fireEvent.click(emeraldOption);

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
