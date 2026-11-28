import type {
  RevealEasing,
  RevealEffect,
  RevealOptions,
  RevealTrigger,
  ResolvedOptions,
} from "./types";

const defaults: ResolvedOptions = {
  effect: "halftone",
  trigger: "scroll",
  duration: 1000,
  size: 8,
  foreground: "#111111",
  background: "#ffffff",
  foregroundRgb: [17 / 255, 17 / 255, 17 / 255],
  backgroundRgb: [1, 1, 1],
  easing: "ease-out",
};

function parseEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
): T {
  if (typeof value === "string" && allowed.includes(value as T)) {
    return value as T;
  }
  throw new TypeError(`Invalid ${label}: ${String(value)}`);
}

function parseNumber(
  value: unknown,
  fromAttribute: boolean,
  label: string,
  min: number,
  max: number,
): number {
  const validType = fromAttribute
    ? typeof value === "string"
    : typeof value === "number";

  const number = fromAttribute ? Number(value) : value;

  if (
    !validType ||
    typeof number !== "number" ||
    !Number.isFinite(number) ||
    number < min ||
    number > max
  ) {
    throw new TypeError(
      `${label} must be a finite number from ${min} to ${max}`,
    );
  }

  return number;
}

function parseColor(value: unknown): string {
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value)) {
    throw new TypeError("Color must be a six-digit hex value such as #112233");
  }
  return value.toLowerCase();
}

function toRgb(color: string): [number, number, number] {
  return [
    Number.parseInt(color.slice(1, 3), 16) / 255,
    Number.parseInt(color.slice(3, 5), 16) / 255,
    Number.parseInt(color.slice(5, 7), 16) / 255,
  ];
}

function resolve<T>(
  jsValue: unknown,
  attributeValue: string | null,
  fallback: T,
  parse: (value: unknown, fromAttribute: boolean) => T,
): T {
  if (jsValue !== undefined) return parse(jsValue, false);
  if (attributeValue === null) return fallback;

  try {
    return parse(attributeValue, true);
  } catch {
    return fallback;
  }
}

export function parseOptions(
  image: Pick<HTMLImageElement, "getAttribute">,
  options: RevealOptions = {},
): ResolvedOptions {
  if (
    options === null ||
    typeof options !== "object" ||
    Array.isArray(options)
  ) {
    throw new TypeError("Options must be an object");
  }

  const effect = resolve<RevealEffect>(
    options.effect,
    image.getAttribute("data-reveal"),
    defaults.effect,
    (value) => parseEnum(value, ["halftone", "dither"], "effect"),
  );
  const trigger = resolve<RevealTrigger>(
    options.trigger,
    image.getAttribute("data-trigger"),
    defaults.trigger,
    (value) =>
      parseEnum(value, ["scroll", "hover", "load", "manual"], "trigger"),
  );
  const duration = resolve(
    options.duration,
    image.getAttribute("data-duration"),
    defaults.duration,
    (value, fromAttribute) =>
      parseNumber(value, fromAttribute, "duration", 100, 5000),
  );
  const size = resolve(
    options.size,
    image.getAttribute("data-size"),
    defaults.size,
    (value, fromAttribute) => parseNumber(value, fromAttribute, "size", 2, 32),
  );
  const foreground = resolve(
    options.foreground,
    image.getAttribute("data-foreground"),
    defaults.foreground,
    (value) => parseColor(value),
  );
  const background = resolve(
    options.background,
    image.getAttribute("data-background"),
    defaults.background,
    (value) => parseColor(value),
  );
  const easing = resolve<RevealEasing>(
    options.easing,
    image.getAttribute("data-easing"),
    defaults.easing,
    (value) =>
      parseEnum(value, ["linear", "ease-out", "ease-in-out"], "easing"),
  );

  return {
    effect,
    trigger,
    duration,
    size,
    foreground,
    background,
    foregroundRgb: toRgb(foreground),
    backgroundRgb: toRgb(background),
    easing,
  };
}
