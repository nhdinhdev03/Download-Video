import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  addRecentItem,
  clearRecentHistory,
  formatShortUrl,
  groupRecentByDate,
  MAX_RECENT_ITEMS,
  normalizeRecentUrl,
  readRecentHistory,
  RECENT_STORAGE_KEY,
  removeRecentItem,
  restoreRecentHistory,
} from "./recentHistory";

describe("recentHistory storage utility", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("stores entries under dedicated key, keeps max 20 newest-first, and deduplicates", () => {
    for (let i = 1; i <= 25; i += 1) {
      addRecentItem({
        url: `https://www.tiktok.com/@user/video/${i}`,
        platform: "tiktok",
        title: `Video ${i}`,
        readyAt: 1000 + i,
      });
    }

    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    expect(raw).toBeTruthy();

    const list = readRecentHistory();
    expect(list).toHaveLength(MAX_RECENT_ITEMS);
    expect(list[0].url).toBe("https://www.tiktok.com/@user/video/25");
    expect(list[19].url).toBe("https://www.tiktok.com/@user/video/6");

    // Duplicate URL (with trailing slash difference) moves to top and preserves title when empty
    addRecentItem({
      url: "https://www.tiktok.com/@user/video/10/",
      platform: "tiktok",
      title: "",
      readyAt: 99999,
    });

    const deduped = readRecentHistory();
    expect(deduped).toHaveLength(MAX_RECENT_ITEMS);
    expect(deduped[0].title).toBe("Video 10");
    expect(deduped[0].readyAt).toBe(99999);
    expect(
      deduped.filter(
        (item) =>
          normalizeRecentUrl(item.url) ===
          "https://www.tiktok.com/@user/video/10"
      )
    ).toHaveLength(1);
  });

  test("preserves case-sensitive path IDs when normalizing URLs", () => {
    expect(normalizeRecentUrl("HTTPS://WWW.CapCut.com/tv2/ZSsgNg1gc/")).toBe(
      "https://www.capcut.com/tv2/ZSsgNg1gc"
    );
    expect(
      formatShortUrl("https://www.capcut.com/tv2/ZSsgNg1gc/")
    ).toBe("capcut.com/tv2/ZSsgNg1gc/");
  });

  test("removes a single item and clears only app history key without touching other keys", () => {
    window.localStorage.setItem("theme:palette", "emerald");
    window.localStorage.setItem("app:lang", "vi");

    addRecentItem({
      url: "https://www.capcut.com/tv2/ZSsgNg1gc/",
      platform: "capcut",
      title: "CapCut A",
      readyAt: 2000,
    });
    addRecentItem({
      url: "https://www.facebook.com/share/v/1FERcpgDrc/",
      platform: "facebook",
      title: "Facebook B",
      readyAt: 3000,
    });
    addRecentItem({
      url: "https://youtu.be/jNQXAC9IVRw",
      platform: "youtube",
      title: "Me at the zoo",
      readyAt: 4000,
    });

    removeRecentItem("https://www.capcut.com/tv2/ZSsgNg1gc/");
    expect(readRecentHistory()).toHaveLength(2);
    expect(readRecentHistory()[0].platform).toBe("youtube");
    expect(readRecentHistory()[1].platform).toBe("facebook");

    clearRecentHistory();
    expect(readRecentHistory()).toHaveLength(0);
    expect(window.localStorage.getItem(RECENT_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem("theme:palette")).toBe("emerald");
    expect(window.localStorage.getItem("app:lang")).toBe("vi");
  });

  test("handles corrupted JSON and blocked localStorage safely without throwing", () => {
    window.localStorage.setItem(RECENT_STORAGE_KEY, "{broken-json");
    expect(readRecentHistory()).toEqual([]);

    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify({ not: "array" }));
    expect(readRecentHistory()).toEqual([]);

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });

    expect(() => readRecentHistory()).not.toThrow();
    expect(readRecentHistory()).toEqual([]);
    expect(() =>
      addRecentItem({
        url: "https://www.capcut.com/tv2/ZSsgNg1gc/",
        platform: "capcut",
      })
    ).not.toThrow();
    expect(() => clearRecentHistory()).not.toThrow();
  });

  test("sanitizes optional thumbnails, restores snapshots for Undo, and groups items by date", () => {
    const now = new Date(2026, 11, 12, 14, 0, 0).getTime();
    const todayTs = new Date(2026, 11, 12, 10, 0, 0).getTime();
    const yesterdayTs = new Date(2026, 11, 11, 22, 0, 0).getTime();
    const threeDaysAgoTs = new Date(2026, 11, 9, 12, 0, 0).getTime();
    const earlierTs = new Date(2026, 10, 20, 9, 0, 0).getTime();

    addRecentItem({
      url: "https://youtu.be/jNQXAC9IVRw",
      platform: "youtube",
      title: "Today YT",
      thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
      readyAt: todayTs,
    });
    addRecentItem({
      url: "https://www.tiktok.com/@a/video/111",
      platform: "tiktok",
      title: "Unsafe Thumb",
      thumbnail: "javascript:alert(1)",
      readyAt: yesterdayTs,
    });
    addRecentItem({
      url: "https://www.facebook.com/watch/?v=123",
      platform: "facebook",
      title: "Three Days Ago",
      readyAt: threeDaysAgoTs,
    });
    addRecentItem({
      url: "https://www.capcut.com/tv2/OLD999/",
      platform: "capcut",
      title: "Older Item",
      readyAt: earlierTs,
    });

    const list = readRecentHistory();
    expect(list[0].thumbnail).toBe(
      "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg"
    );
    expect(list[1].thumbnail).toBeUndefined();

    const groups = groupRecentByDate(list, now);
    expect(groups.map((g) => g.id)).toEqual([
      "today",
      "yesterday",
      "last7Days",
      "earlier",
    ]);

    // Clear and restore snapshot via Undo helper
    const snapshot = readRecentHistory();
    clearRecentHistory();
    expect(readRecentHistory()).toHaveLength(0);

    const restored = restoreRecentHistory(snapshot);
    expect(restored).toHaveLength(4);
    expect(readRecentHistory()[0].title).toBe("Today YT");
  });
});
