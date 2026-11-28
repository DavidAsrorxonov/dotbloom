import { describe, expect, it } from "vitest";
import { ease, interpolateProgress } from "../src/animation";

describe("animation helpers", () => {
  it.each(["linear", "ease-out", "ease-in-out"] as const)(
    "%s easing has exact endpoints and is monotonic",
    (easing) => {
      expect(ease(0, easing)).toBe(0);
      expect(ease(1, easing)).toBe(1);

      let previous = 0;
      for (let i = 1; i <= 100; i += 1) {
        const current = ease(i / 100, easing);
        expect(current).toBeGreaterThanOrEqual(previous);
        previous = current;
      }
    },
  );

  it("interpolates toward either endpoint", () => {
    expect(interpolateProgress(0, 1, 0, 1000, "linear")).toBe(0);
    expect(interpolateProgress(0, 1, 500, 1000, "linear")).toBe(0.5);
    expect(interpolateProgress(0, 1, 1000, 1000, "linear")).toBe(1);
    expect(interpolateProgress(0.75, 0, 1000, 1000, "linear")).toBe(0);
  });

  it("clamps elapsed time to the animation interval", () => {
    expect(interpolateProgress(0, 1, -10, 1000, "linear")).toBe(0);
    expect(interpolateProgress(0, 1, 1500, 1000, "linear")).toBe(1);
  });

  it("rejects non-finite values and non-positive durations", () => {
    expect(() => interpolateProgress(0, 1, Number.NaN, 1000, "linear")).toThrow(
      /finite/,
    );
    expect(() => interpolateProgress(0, 1, 0, 0, "linear")).toThrow(/duration/);
  });
});
