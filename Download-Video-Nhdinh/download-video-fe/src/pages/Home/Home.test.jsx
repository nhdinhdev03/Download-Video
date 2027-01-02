import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "../../App";
import { COPYRIGHT_ACK_KEY } from "../../components/CopyrightNotice/CopyrightNoticeModal";
import { resetHealthCacheForTests } from "../../utils/api";

const link = "https://youtu.be/jNQXAC9IVRw";
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

beforeEach(() => {
  resetHealthCacheForTests();
  window.localStorage.clear();
  window.sessionStorage.setItem(COPYRIGHT_ACK_KEY, "1");
  window.history.replaceState({}, "", "/");
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => ({
    ok: true,
    json: async () => String(input).includes("/health")
      ? { ok: true, ffmpeg: true }
      : {
          title: "Sample clip",
          platform: "youtube",
          qualities: [2160, 1080, 720],
          audioAvailable: true,
          webpageUrl: link,
        },
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else delete navigator.clipboard;
});

test("drop accepts URL lists, ignores comments and shows an inline error for unsupported text", async () => {
  render(<App />);
  const field = screen.getByLabelText(/Dán liên kết video/i);
  const dataTransfer = {
    types: ["text/plain"],
    getData: (type) => type === "text/plain" ? "not a link" : "",
  };
  fireEvent.dragOver(field, { dataTransfer });
  expect(dataTransfer.dropEffect).toBe("copy");
  fireEvent.drop(field, { dataTransfer });
  expect(field).toHaveFocus();
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("alert")).toHaveTextContent(/Chưa nhận diện/i);
  fireEvent.drop(field, { dataTransfer: {
    getData: (type) => type === "text/uri-list" ? `# shared\r\n${link}\r\n` : "",
  }});
  expect(window.location.pathname).toBe("/download/youtube");
  await screen.findByRole("heading", { name: "Sample clip" }, { timeout: 4000 });
  expect(new URLSearchParams(window.location.search).get("url")).toBe(link);
});

test("a late clipboard response cannot replace a newer typed URL", async () => {
  let resolve;
  const pending = new Promise((res) => { resolve = res; });
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { readText: () => pending },
  });
  render(<App />);
  const paste = screen.getByRole("button", { name: "Dán liên kết từ bộ nhớ tạm" });
  fireEvent.click(paste);
  expect(paste).toBeDisabled();
  const field = screen.getByLabelText(/Dán liên kết video/i);
  const newer = "https://www.instagram.com/reel/ABC/";
  fireEvent.change(field, { target: { value: newer } });
  await act(async () => resolve(link));
  expect(field).toHaveValue(newer);
  expect(paste).toBeEnabled();
  expect(window.location.pathname).toBe("/");
});

test("platform tab navigation wraps and exposes the selected tool", async () => {
  render(<App />);
  await screen.findByText(/Hệ thống hoạt động/);
  const tabs = screen.getAllByRole("tab");
  fireEvent.keyDown(tabs[0], { key: "ArrowLeft" });
  expect(tabs.at(-1)).toHaveFocus();
  expect(tabs.at(-1)).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("link", { name: /Mở trình tải YouTube/ })).toHaveAttribute("href", "/download/youtube");
  fireEvent.keyDown(tabs.at(-1), { key: "Home" });
  expect(tabs[0]).toHaveFocus();
});

test("paste outside a field opens preview, selects the mobile 1080p option and supports arrow keys", async () => {
  vi.stubGlobal("innerWidth", 390);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: query === "(pointer: coarse)" || query === "(max-width: 960px)",
    addEventListener() {},
    removeEventListener() {},
  }));
  render(<App />);
  const clipboardData = { getData: () => link };
  const editor = document.createElement("textarea");
  document.body.appendChild(editor);
  fireEvent.paste(editor, { clipboardData });
  editor.remove();
  expect(window.location.pathname).toBe("/");
  fireEvent.paste(document.body, { clipboardData });
  const option = await screen.findByRole("radio", { name: /MP4 · 1080p/ });
  expect(option).toHaveAttribute("aria-checked", "true");
  fireEvent.keyDown(option, { key: "ArrowDown" });
  const next = screen.getByRole("radio", { name: /MP4 · 720p/ });
  expect(next).toHaveFocus();
  expect(next).toHaveAttribute("aria-checked", "true");
});

test("opens a shared link with one preview request under StrictMode", async () => {
  window.history.replaceState({}, "", "/download/youtube?url=" + encodeURIComponent(link));
  render(<StrictMode><App /></StrictMode>);
  await screen.findByRole("heading", { name: "Sample clip" }, { timeout: 4000 });
  const requests = globalThis.fetch.mock.calls.filter(([url]) => String(url).endsWith("/youtube/preview"));
  expect(requests).toHaveLength(1);
  expect(requests[0][1].signal.aborted).toBe(false);
});
