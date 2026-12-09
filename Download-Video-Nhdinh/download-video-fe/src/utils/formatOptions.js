const SUPPORTED_HEIGHTS = [4320, 2160, 1440, 1080, 720, 480, 360, 240, 144];

function formatResTag(height) {
  if (height === 4320) return "4320p (8K)";
  if (height === 2160) return "2160p (4K)";
  if (height === 1440) return "1440p (2K)";
  return `${height}p`;
}

export function formatFriendlyResolution(height) {
  if (!height || typeof height !== "number") return "";
  if (height >= 4320) return "8K";
  if (height >= 2160) return "4K";
  if (height >= 1440) return "2K";
  return `${height}p`;
}

export function formatCodecLabel(codec) {
  if (!codec) return "";
  const c = String(codec).toLowerCase();
  if (c === "h264" || c.startsWith("avc")) return "H.264";
  if (c === "hevc" || c === "h265" || c.startsWith("hev") || c.startsWith("hvc"))
    return "HEVC";
  if (c === "av1" || c.startsWith("av01")) return "AV1";
  if (c === "vp9" || c.startsWith("vp09")) return "VP9";
  return c.toUpperCase();
}

function buildVideoLabel({ height, fps, hasAudio, t, isBest = false }) {
  const parts = isBest
    ? [t("downloader.formatOriginalBest")]
    : ["MP4"];
  if (height) {
    parts.push(formatResTag(height));
  }
  if (fps && fps >= 50 && (!height || height >= 720)) {
    parts.push(`${fps}fps`);
  }
  if (hasAudio) {
    parts.push(t("downloader.formatWithAudio"));
  }
  return parts.join(" · ");
}

/**
 * Builds decision-friendly format options strictly from verified backend VideoInfo data.
 * - Never advertises a resolution higher than what the source actually provides.
 * - Only labels "Chất lượng gốc" when backend confirms a YouTube lossless/original source tier.
 * - Only appends "Có âm thanh" when preview.audioAvailable is confirmed true.
 * - Signals `isSingleOption: true` when backend offers only 1 format so UI can skip redundant selection.
 */
export function buildFormatOptions(preview, t) {
  if (!preview) {
    return {
      options: [
        { id: "best", label: t("downloader.formatAutoBest"), isAudio: false, detail: null },
        { id: "mp3", label: t("downloader.formatAudioOnly"), isAudio: true, detail: null },
      ],
      isSingleOption: false,
    };
  }

  const hasAudio = preview.audioAvailable === true;
  const highFps = preview.fps && preview.fps >= 50 ? preview.fps : null;
  const detailByHeight = new Map();
  if (Array.isArray(preview.qualityDetails)) {
    for (const d of preview.qualityDetails) {
      if (d && typeof d.height === "number" && !detailByHeight.has(d.height)) {
        detailByHeight.set(d.height, d);
      }
    }
  }

  const uniqueHeights = [];
  if (Array.isArray(preview.qualities)) {
    for (const h of preview.qualities) {
      if (SUPPORTED_HEIGHTS.includes(h) && !uniqueHeights.includes(h)) {
        uniqueHeights.push(h);
      }
    }
  }
  uniqueHeights.sort((a, b) => b - a);

  const topHeight =
    uniqueHeights[0] ||
    (typeof preview.height === "number" && preview.height >= 144
      ? preview.height
      : null);
  const topDetail = topHeight ? detailByHeight.get(topHeight) || null : null;
  const topFps = topDetail?.fps && topDetail.fps >= 50 ? topDetail.fps : highFps;
  const supportsOriginalLabel = preview.platform === "youtube";

  const options = [
    {
      id: "best",
      label: topHeight
        ? buildVideoLabel({
            height: topHeight,
            fps: topFps,
            hasAudio,
            t,
            isBest: supportsOriginalLabel,
          })
        : hasAudio
        ? `${t("downloader.formatAutoBest")} · ${t("downloader.formatWithAudio")}`
        : t("downloader.formatAutoBest"),
      isAudio: false,
      detail: topDetail,
    },
  ];

  for (const h of uniqueHeights.slice(1)) {
    const detail = detailByHeight.get(h) || null;
    const tierFps = detail?.fps && detail.fps >= 50 ? detail.fps : highFps;
    options.push({
      id: `${h}p`,
      label: buildVideoLabel({ height: h, fps: tierFps, hasAudio, t }),
      isAudio: false,
      detail,
    });
  }

  if (hasAudio) {
    options.push({
      id: "mp3",
      label: t("downloader.formatAudioOnly"),
      isAudio: true,
      detail: null,
    });
  }

  return {
    options,
    isSingleOption: options.length <= 1,
  };
}
