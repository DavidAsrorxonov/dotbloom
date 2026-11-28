import { describe, expect, it } from "vitest";
import { parseOptions } from "../src/options";

function imageWith(
  attributes: Record<string, string> = {},
): Pick<HTMLImageElement, "getAttribute"> {
  return {
    getAttribute: (name) => attributes[name] ?? null,
  };
}

describe("parseOptions", () => {
  it("uses defaults when no options or attributes are provided", () => {
    const result = parseOptions(imageWith());

    expect(result.effect).toBe("halftone");
    expect(result.trigger).toBe("scroll");
    expect(result.duration).toBe(1000);
    expect(result.size).toBe(8);
    expect(result.easing).toBe("ease-out");
    expect(result.foregroundRgb).toEqual([17 / 255, 17 / 255, 17 / 255]);
    expect(result.backgroundRgb).toEqual([1, 1, 1]);
  });

  it("uses attributes unless an explicit option overrides them", () => {
    const result = parseOptions(
      imageWith({
        "data-reveal": "dither",
        "data-trigger": "hover",
        "data-duration": "1500",
      }),
      { trigger: "manual" },
    );

    expect(result.effect).toBe("dither");
    expect(result.trigger).toBe("manual");
    expect(result.duration).toBe(1500);
  });

  it("falls back to defaults for invalid attributes", () => {
    const result = parseOptions(
      imageWith({
        "data-reveal": "unknown",
        "data-duration": "not-a-number",
      }),
    );

    expect(result.effect).toBe("halftone");
    expect(result.duration).toBe(1000);
  });

  it("throws for invalid explicit JavaScript options", () => {
    expect(() => parseOptions(imageWith(), { duration: Number.NaN })).toThrow(
      /duration/,
    );
    expect(() =>
      parseOptions(imageWith(), { effect: "unknown" as never }),
    ).toThrow(/effect/);
    expect(() => parseOptions(imageWith(), { foreground: "red" })).toThrow(
      /hex/,
    );
  });

  it("converts explicit hex colors to normalized RGB", () => {
    const result = parseOptions(imageWith(), {
      foreground: "#336699",
    });

    expect(result.foreground).toBe("#336699");
    expect(result.foregroundRgb).toEqual([0x33 / 255, 0x66 / 255, 0x99 / 255]);
  });
});
