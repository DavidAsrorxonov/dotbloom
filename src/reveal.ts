import { interpolateProgress } from "./animation";
import { parseOptions } from "./options";
import { createRenderer, type Effect } from "./renderer";
import type { RevealController, RevealOptions } from "./types";

const controllers = new WeakMap<HTMLImageElement, RevealController>();

export function reveal(
  image: HTMLImageElement,
  options: RevealOptions = {},
): RevealController {
  if (typeof HTMLImageElement === "undefined" || !(image instanceof HTMLImageElement)) {
    throw new TypeError("reveal() requires an HTMLImageElement");
  }

  const existing = controllers.get(image);
  if (existing) return existing;

  const resolved = parseOptions(image, options);
  let progress = 0;
  let ready = false;
  let destroyed = false;
  let fallback = false;
  let frame: number | null = null;
  let pending: { target: number; animate: boolean } | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let renderer: ReturnType<typeof createRenderer> | null = null;
  let readinessObserver: ResizeObserver | null = null;
  let rendererResizeObserver: ResizeObserver | null = null;
  let scrollObserver: IntersectionObserver | null = null;
  let hoverObserver: IntersectionObserver | null = null;
  let observingWindowResize = false;
  let observingRendererWindowResize = false;
  let scrollActivated = resolved.trigger !== "scroll";
  let hoverActivated = resolved.trigger !== "hover";
  let scrollPlayed = false;
  let loadPlayed = false;
  const motionQuery =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  const parent = image.parentElement;
  const onLoad = () => initialize();
  const onError = () => {
    fallbackToNative("The source image failed to load");
  };
  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType !== "touch") animateTo(1);
  };
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") animateTo(0);
  };

  function removeImageListeners() {
    image.removeEventListener("load", onLoad);
    image.removeEventListener("error", onError);
  }

  function stopWaitingForLayout() {
    readinessObserver?.disconnect();
    readinessObserver = null;
    if (observingWindowResize) {
      window.removeEventListener("resize", initialize);
      observingWindowResize = false;
    }
  }

  function stopObservingRendererSize() {
    rendererResizeObserver?.disconnect();
    rendererResizeObserver = null;
    if (observingRendererWindowResize) {
      window.removeEventListener("resize", draw);
      observingRendererWindowResize = false;
    }
  }

  function removeMotionListener() {
    if (!motionQuery) return;
    if (typeof motionQuery.removeEventListener === "function") {
      motionQuery.removeEventListener("change", onMotionChange);
    } else {
      motionQuery.removeListener(onMotionChange);
    }
  }

  function onMotionChange(event: MediaQueryListEvent) {
    if (event.matches) {
      fallbackToNative("Reduced motion is enabled");
    }
  }

  function observeRendererSize() {
    if (rendererResizeObserver || observingRendererWindowResize || !canvas) {
      return;
    }

    if (typeof ResizeObserver !== "undefined") {
      rendererResizeObserver = new ResizeObserver(() => draw());
      rendererResizeObserver.observe(image);
      if (parent) rendererResizeObserver.observe(parent);
    } else {
      window.addEventListener("resize", draw);
      observingRendererWindowResize = true;
    }
  }

  function onContextLost(event: Event) {
    event.preventDefault();
    fallbackToNative("The WebGL context was lost");
  }

  function stopObservingScroll() {
    scrollObserver?.disconnect();
    scrollObserver = null;
  }

  function stopObservingHover() {
    hoverObserver?.disconnect();
    hoverObserver = null;
  }

  function removeHoverListeners() {
    image.removeEventListener("pointerenter", onPointerEnter);
    image.removeEventListener("pointerleave", onPointerLeave);
  }

  function fallbackToNative(reason: string, error?: unknown) {
    if (fallback || destroyed) return;

    fallback = true;
    progress = 1;
    pending = null;
    cancelAnimation();
    removeImageListeners();
    stopWaitingForLayout();
    stopObservingRendererSize();
    stopObservingScroll();
    stopObservingHover();
    removeHoverListeners();
    removeMotionListener();
    releaseRenderer();

    if (error === undefined) {
      console.warn(`Dotbloom is using the native image: ${reason}`);
    } else {
      console.error(`Dotbloom is using the native image: ${reason}`, error);
    }
  }

  function cancelAnimation() {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }

  function releaseRenderer() {
    stopObservingRendererSize();
    canvas?.removeEventListener("webglcontextlost", onContextLost);
    renderer?.dispose();
    renderer = null;
    canvas?.remove();
    canvas = null;
  }

  function validLayout(): boolean {
    if (!parent) return false;

    const parentStyle = window.getComputedStyle(parent);
    const imageStyle = window.getComputedStyle(image);
    const parentRect = parent.getBoundingClientRect();
    const imageRect = image.getBoundingClientRect();

    return (
      parentStyle.position === "relative" &&
      imageStyle.display === "block" &&
      imageStyle.objectFit === "fill" &&
      Math.abs(imageRect.width - parent.clientWidth) <= 1 &&
      Math.abs(imageRect.height - parent.clientHeight) <= 1 &&
      parentRect.width > 0 &&
      parentRect.height > 0
    );
  }

  function isWaitingForLayout(): boolean {
    if (!parent) return false;
    const parentRect = parent.getBoundingClientRect();
    const imageRect = image.getBoundingClientRect();
    return (
      parent.clientWidth <= 0 ||
      parent.clientHeight <= 0 ||
      imageRect.width <= 0 ||
      imageRect.height <= 0 ||
      parentRect.width <= 0 ||
      parentRect.height <= 0
    );
  }

  function waitForLayout() {
    if (readinessObserver || observingWindowResize) return;

    if (typeof ResizeObserver !== "undefined" && parent) {
      readinessObserver = new ResizeObserver(initialize);
      readinessObserver.observe(parent);
      readinessObserver.observe(image);
    } else {
      window.addEventListener("resize", initialize);
      observingWindowResize = true;
    }
  }

  function ensureRenderer(): boolean {
    if (renderer && canvas) return true;
    if (!parent) return false;

    const nextCanvas = document.createElement("canvas");
    nextCanvas.setAttribute("aria-hidden", "true");
    nextCanvas.tabIndex = -1;
    nextCanvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;visibility:hidden;";

    parent.append(nextCanvas);
    canvas = nextCanvas;
    nextCanvas.addEventListener("webglcontextlost", onContextLost, false);
    let nextRenderer: ReturnType<typeof createRenderer> | null = null;

    try {
      nextRenderer = createRenderer(nextCanvas, image, resolved);
      nextRenderer.render(resolved.effect as Effect, progress);
      renderer = nextRenderer;
      nextCanvas.style.visibility = "visible";
      observeRendererSize();
      return true;
    } catch (error) {
      nextRenderer?.dispose();
      nextCanvas.removeEventListener("webglcontextlost", onContextLost);
      nextCanvas.remove();
      canvas = null;
      fallbackToNative("WebGL initialization failed", error);
      return false;
    }
  }

  function draw() {
    if (destroyed || fallback || !ready) return;

    if (progress >= 1) {
      releaseRenderer();
      return;
    }

    try {
      if (!ensureRenderer()) {
        fallbackToNative("The image has no supported overlay container");
        return;
      }
      renderer?.render(resolved.effect as Effect, progress);
    } catch (error) {
      fallbackToNative("WebGL rendering failed", error);
    }
  }

  function animateTo(target: number) {
    if (destroyed || fallback) return;

    if (!ready) {
      pending = { target, animate: true };
      return;
    }
    if (target === progress) return;

    cancelAnimation();
    const start = progress;
    const startTime = performance.now();
    const duration = resolved.duration * Math.abs(target - start);

    const tick = (timestamp: number) => {
      frame = null;
      if (destroyed || fallback) return;

      progress = interpolateProgress(
        start,
        target,
        timestamp - startTime,
        duration,
        resolved.easing,
      );
      draw();

      if (progress !== target && !fallback) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
  }

  function activateScrollTrigger() {
    if (destroyed || fallback || scrollActivated) return;
    scrollActivated = true;
    stopObservingScroll();
    initialize();
  }

  function observeScrollTrigger() {
    if (destroyed || fallback || resolved.trigger !== "scroll") return;

    if (typeof IntersectionObserver === "undefined") {
      scrollActivated = true;
      console.warn(
        "Dotbloom: IntersectionObserver is unavailable; using image-load trigger behavior.",
      );
      initialize();
      return;
    }

    scrollObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target !== image || !entry.isIntersecting) continue;

          const imageIsLargerThanViewport =
            image.getBoundingClientRect().width > window.innerWidth ||
            image.getBoundingClientRect().height > window.innerHeight;
          const reachedTriggerThreshold =
            entry.intersectionRatio >= 0.1 ||
            (imageIsLargerThanViewport && entry.intersectionRatio > 0);

          if (reachedTriggerThreshold) {
            activateScrollTrigger();
            return;
          }
        }
      },
      { threshold: [0, 0.1] },
    );
    scrollObserver.observe(image);
  }

  function activateHoverTrigger() {
    if (destroyed || fallback || hoverActivated) return;
    hoverActivated = true;
    stopObservingHover();
    initialize();
  }

  function observeHoverTrigger() {
    if (destroyed || fallback || resolved.trigger !== "hover") return;

    if (
      typeof window.matchMedia !== "function" ||
      !window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches
    ) {
      fallbackToNative("The hover trigger requires a hover-capable pointer");
      return;
    }

    image.addEventListener("pointerenter", onPointerEnter);
    image.addEventListener("pointerleave", onPointerLeave);

    if (typeof IntersectionObserver === "undefined") {
      hoverActivated = true;
      initialize();
      return;
    }

    hoverObserver = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) =>
              entry.target === image &&
              entry.isIntersecting &&
              entry.intersectionRatio > 0,
          )
        ) {
          activateHoverTrigger();
        }
      },
      { threshold: 0 },
    );
    hoverObserver.observe(image);
  }

  function initialize() {
    if (destroyed || ready || fallback) return;
    if (!scrollActivated) return;
    if (!hoverActivated) return;

    if (!image.complete) return;

    if (image.naturalWidth <= 0 || image.naturalHeight <= 0) {
      fallbackToNative("The loaded image has no usable dimensions");
      return;
    }

    if (isWaitingForLayout()) {
      waitForLayout();
      return;
    }

    if (!validLayout()) {
      fallbackToNative("The image or its container uses an unsupported layout");
      return;
    }

    removeImageListeners();
    stopWaitingForLayout();
    ready = true;
    draw();

    const queued = pending;
    pending = null;
    if (queued) {
      if (queued.animate) {
        animateTo(queued.target);
      } else {
        progress = queued.target;
        draw();
      }
    }

    if (
      resolved.trigger === "scroll" &&
      !scrollPlayed &&
      !destroyed &&
      !fallback
    ) {
      scrollPlayed = true;
      animateTo(1);
    }

    if (resolved.trigger === "load" && !loadPlayed && !destroyed && !fallback) {
      loadPlayed = true;
      animateTo(1);
    }
  }

  image.addEventListener("load", onLoad);
  image.addEventListener("error", onError);
  if (motionQuery) {
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", onMotionChange);
    } else {
      motionQuery.addListener(onMotionChange);
    }
    if (motionQuery.matches) {
      fallbackToNative("Reduced motion is enabled");
    }
  }
  observeScrollTrigger();
  observeHoverTrigger();

  if (image.complete) initialize();

  const controller: RevealController = {
    play() {
      animateTo(1);
    },
    reverse() {
      animateTo(0);
    },
    setProgress(value: number) {
      if (!Number.isFinite(value)) {
        throw new TypeError("Progress must be a finite number");
      }
      if (destroyed || fallback) return;

      cancelAnimation();
      progress = Math.min(1, Math.max(0, value));

      if (!ready) {
        pending = { target: progress, animate: false };
      } else {
        draw();
      }
    },
    destroy() {
      if (destroyed) return;

      destroyed = true;
      cancelAnimation();
      removeImageListeners();
      stopWaitingForLayout();
      stopObservingRendererSize();
      stopObservingScroll();
      stopObservingHover();
      removeHoverListeners();
      removeMotionListener();
      releaseRenderer();
      controllers.delete(image);
    },
    get progress() {
      return progress;
    },
  };

  controllers.set(image, controller);
  return controller;
}

function isDataRevealImage(element: Element): element is HTMLImageElement {
  return (
    element.tagName.toLowerCase() === "img" &&
    element.hasAttribute("data-reveal")
  );
}

export function init(root?: Document | Element): RevealController[] {
  const scanRoot =
    root ?? (typeof document === "undefined" ? undefined : document);
  if (!scanRoot) return [];

  const images: HTMLImageElement[] = [];

  if (scanRoot.nodeType === 1) {
    const rootElement = scanRoot as Element;
    if (isDataRevealImage(rootElement)) images.push(rootElement);
  }

  images.push(
    ...Array.from(
      scanRoot.querySelectorAll<HTMLImageElement>("img[data-reveal]"),
    ),
  );

  return images.map((image) => reveal(image));
}
