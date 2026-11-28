export type RevealEffect = "halftone" | "dither";
export type RevealTrigger = "scroll" | "hover" | "load" | "manual";
export type RevealEasing = "linear" | "ease-out" | "ease-in-out";

export interface RevealOptions {
  effect?: RevealEffect;
  trigger?: RevealTrigger;
  duration?: number;
  size?: number;
  foreground?: string;
  background?: string;
  easing?: RevealEasing;
}

export interface ResolvedOptions {
  effect: RevealEffect;
  trigger: RevealTrigger;
  duration: number;
  size: number;
  foreground: string;
  background: string;
  foregroundRgb: [number, number, number];
  backgroundRgb: [number, number, number];
  easing: RevealEasing;
}

export interface RevealController {
  play(): void;
  reverse(): void;
  setProgress(value: number): void;
  destroy(): void;
  readonly progress: number;
}
