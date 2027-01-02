import { memo } from "react";
import "./Signal.scss";

// Two static paths keep the number of elements independent of the number of bars.
function makeBars(offset) {
  let path = "";
  for (let x = offset; x < 480; x += 14) {
    const envelope = 0.62 + 0.38 * Math.cos((x - 170) / 55);
    const beat = Math.abs(Math.sin(x * 0.047) + 0.62 * Math.sin(x * 0.127));
    const height = Math.round(4 + envelope * beat * (40 + 17 * Math.sin(x * 2.21)));
    path += `M${x} ${100 - height}v${height * 2}`;
  }
  return path;
}

const primary = makeBars(3);
const secondary = makeBars(10);

export default memo(function Signal() {
  return (
    <svg className="signal" viewBox="0 0 480 200" preserveAspectRatio="none" aria-hidden="true">
      <path d={primary} />
      <path d={secondary} />
    </svg>
  );
});
