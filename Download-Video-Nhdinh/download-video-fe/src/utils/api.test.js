import { afterEach, expect, test, vi } from "vitest";
import { getCachedServerHealth, resetHealthCacheForTests } from "./api";

afterEach(() => {
  resetHealthCacheForTests();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("shares one health probe across clients and refreshes only after expiry or retry", async () => {
  vi.useFakeTimers();
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ ok: true, ffmpeg: true }),
  });
  const first = getCachedServerHealth();
  expect(getCachedServerHealth()).toBe(first);
  expect(await first).toMatchObject({ ok: true, ffmpeg: true });
  await getCachedServerHealth();
  expect(fetch).toHaveBeenCalledTimes(1);
  await getCachedServerHealth({ refresh: true });
  expect(fetch).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60_001);
  await getCachedServerHealth();
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("a failed health refresh discards stale results and allows retry", async () => {
  const fetch = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) })
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: false }) });
  await getCachedServerHealth();
  await expect(getCachedServerHealth({ refresh: true })).rejects.toThrow("503");
  expect(await getCachedServerHealth()).toEqual({ ok: false });
  expect(fetch).toHaveBeenCalledTimes(3);
});
