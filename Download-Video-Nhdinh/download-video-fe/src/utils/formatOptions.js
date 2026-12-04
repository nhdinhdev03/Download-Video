const SUPPORTED_HEIGHTS = [2160, 1440, 1080, 720, 480, 360, 240, 144];

function formatResTag(height) {
  if (height === 2160) return "2160p (4K)";
  if (height === 1440) return "1440p (2K)";
  return `${height}p`;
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
 * - Never duplicates "Best" and the highest resolution as two separate choices.
 * - Only appends "Có âm thanh" when preview.audioAvailable is confirmed true.
 * - Signals `isSingleOption: true` when backend offers only 1 format so UI can skip redundant selection.
 */
export function buildFormatOptions(preview, t) {
  if (!preview) {
    return {
      options: [
        { id: "best", label: t("downloader.formatAutoBest"), isAudio: false },
        { id: "mp3", label: t("downloader.formatAudioOnly"), isAudio: true },
      ],
      isSingleOption: false,
    };
  }

  const hasAudio = preview.audioAvailable === true;
  const highFps = preview.fps && preview.fps >= 50 ? preview.fps : null;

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

  const options = [
    {
      id: "best",
      label: topHeight
        ? buildVideoLabel({
            height: topHeight,
            fps: highFps,
            hasAudio,
            t,
            isBest: preview.platform === "youtube",
          })
        : hasAudio
        ? `${t("downloader.formatOriginalBest")} · ${t("downloader.formatWithAudio")}`
        : t("downloader.formatOriginalBest"),
      isAudio: false,
    },
  ];

  for (const h of uniqueHeights.slice(1)) {
    options.push({
      id: `${h}p`,
      label: buildVideoLabel({ height: h, fps: highFps, hasAudio, t }),
      isAudio: false,
    });
  }

  if (hasAudio) {
    options.push({
      id: "mp3",
      label: t("downloader.formatAudioOnly"),
      isAudio: true,
    });
  }

  return {
    options,
    isSingleOption: options.length <= 1,
  };
}
