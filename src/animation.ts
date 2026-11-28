import type { RevealEasing } from "./types";

export function ease(t: number, easing: RevealEasing): number {
  const progress = Math.min(1, Math.max(0, t));

  switch (easing) {
    case "linear":
      return progress;
    case "ease-out":
      return 1 - (1 - progress) ** 3;
    case "ease-in-out":
      return progress < 0.5
        ? 4 * progress ** 3
        : 1 - (-2 * progress + 2) ** 3 / 2;
  }
}

export function interpolateProgress(
  start: number,
  end: number,
  elapsed: number,
  duration: number,
  easing: RevealEasing,
): number {
  if (![start, end, elapsed, duration].every(Number.isFinite)) {
    throw new TypeError("Animation values must be finite numbers");
  }
  if (duration <= 0) {
    throw new RangeError("Animation duration must be greater than zero");
  }

  const t = Math.min(1, Math.max(0, elapsed / duration));
  if (t === 0) return start;
  if (t === 1) return end;

  return start + (end - start) * ease(t, easing);
}
