/**
 * Computes the next active tab index for WAI-ARIA horizontal tablists.
 * Returns -1 when the key is not a tab navigation key.
 */
export function getNextTabIndex(key, currentIndex, count) {
  if (count <= 0) return -1;
  if (key === "ArrowRight") return (currentIndex + 1) % count;
  if (key === "ArrowLeft") return (currentIndex - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}
