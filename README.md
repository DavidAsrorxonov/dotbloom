# Dotbloom

**Images, revealed in dots.**

Dotbloom is a small, framework-agnostic TypeScript library that reveals an image from a halftone or ordered-dither treatment. It keeps the original HTML image in the document and uses a decorative WebGL canvas overlay for the effect.

## Installation

When Dotbloom is available on npm, install it with:

```sh
npm install dotbloom
```

Then import the API from the package root:

```ts
import { init, reveal } from "dotbloom";
```

## Demo

Run the local demo from this repository:

```sh
npm install
npm run dev
```

The demo uses a local photograph at `demo/public/demo.jpg` and shows manual, hover, and scroll-triggered examples. The photograph is for local demonstration only; check its permissions and attribution before redistributing it.

## Requirements and layout

Dotbloom enhances an existing `<img>`; it does not replace or reparent it. The image must be inside a dedicated, positioned container, fill that container, and retain its intrinsic aspect ratio. Reserve its dimensions to avoid layout shift.

```html
<div class="image-frame">
  <img src="/images/photo.jpg" alt="A mountain reflected in a lake" />
</div>
```

```css
.image-frame {
  position: relative;
  width: min(100%, 40rem);
}

.image-frame img {
  display: block;
  width: 100%;
  height: auto;
}
```

Use HTML `width` and `height` attributes or a CSS `aspect-ratio` to reserve space when the image loads. The image must fill the container; layouts using cropping (`object-fit: cover`), unusual positioning, or a parent that is not the image's immediate container are unsupported and remain native.

The canvas is decorative, does not intercept pointer events, and is only shown after WebGL setup succeeds. The native image and its `alt` text remain present. Dotbloom targets opaque photographs; transparent source images are not guaranteed to composite exactly.

## API

The public API is exported from the package root:

```ts
import { init, reveal } from "dotbloom";
import type {
  RevealController,
  RevealEffect,
  RevealOptions,
  RevealTrigger,
} from "dotbloom";
```

### Quick start

The shortest setup is to call `reveal()` with an image reference. Give the
image a dedicated positioned parent and initialize after the DOM exists:

```html
<div class="image-frame">
  <img
    id="hero"
    src="/images/hero.jpg"
    width="1200"
    height="800"
    alt="Sunlight over a mountain lake"
  />
</div>
```

```ts
import { reveal } from "dotbloom";

const image = document.querySelector<HTMLImageElement>("#hero");
if (!image) throw new Error("Missing #hero image");

const heroReveal = reveal(image, {
  effect: "halftone",
  trigger: "scroll",
});
```

The `width` and `height` attributes reserve space while the source loads. See
[Requirements and layout](#requirements-and-layout) for the required CSS.

### JavaScript controller

```ts
import { reveal } from "dotbloom";
import type { RevealController } from "dotbloom";

const image = document.querySelector<HTMLImageElement>("#hero");
if (!image) throw new Error("Missing #hero image");

const controller: RevealController = reveal(image, {
  effect: "halftone",
  trigger: "manual",
  duration: 1200,
  size: 8,
  foreground: "#111111",
  background: "#ffffff",
  easing: "ease-out",
});

// Start at the stylized state, then reveal the original photo.
controller.setProgress(0);
controller.play();

// Reverse from the current point, or set a specific position immediately.
controller.reverse();
controller.setProgress(0.5);
console.log(`Current reveal progress: ${controller.progress}`);

// Dispose when removing the image or unmounting its component.
controller.destroy();
```

`reveal()` returns a controller synchronously. Rendering becomes ready after the image has loaded and its layout is supported. Calls made before readiness are queued. Repeated calls for the same live image return its existing controller; destroy it before reinitializing with different options.

Controller methods:

| Member               | Behavior                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `play()`             | Animate from current progress to the original photo (`1`).                                |
| `reverse()`          | Animate from current progress back to the stylized image (`0`).                           |
| `setProgress(value)` | Set progress immediately; finite values are clamped to `[0, 1]`. Non-finite values throw. |
| `progress`           | Read-only logical progress from `0` (stylized) to `1` (original).                         |
| `destroy()`          | Idempotently stop work, remove the overlay and release resources.                         |

After destroy, methods are harmless no-ops (except `setProgress()` still rejects a non-finite argument). In native fallback, progress is `1` and animation methods do nothing.

### HTML attributes and explicit initialization

Add `data-reveal` to images you want to initialize. Its value selects the effect. Call `init()` after the markup is available; importing the package does not scan the document automatically.

```html
<div class="image-frame">
  <img
    src="/images/photo.jpg"
    alt="A mountain reflected in a lake"
    data-reveal="dither"
    data-trigger="scroll"
    data-duration="900"
    data-size="6"
    data-foreground="#171717"
    data-background="#f5f3ef"
    data-easing="ease-out"
  />
</div>
```

```ts
import { init } from "dotbloom";

const controllers = init();
// Or scan a subtree, including a matching root image:
// const controllers = init(document.querySelector("#gallery")!);
```

`init(root?)` returns controllers for matching images. Repeated calls are idempotent for images that already have a live controller. In a non-browser environment, calling `init()` without a root returns an empty array.

Explicit JavaScript options override attributes; attributes override defaults. Invalid or missing attributes use defaults. Invalid explicit JavaScript options throw.

| Option       | Allowed values                              | Default      | Attribute         |
| ------------ | ------------------------------------------- | ------------ | ----------------- |
| `effect`     | `"halftone"`, `"dither"`                    | `"halftone"` | `data-reveal`     |
| `trigger`    | `"scroll"`, `"hover"`, `"load"`, `"manual"` | `"scroll"`   | `data-trigger`    |
| `duration`   | Finite number from 100 to 5000 milliseconds | `1000`       | `data-duration`   |
| `size`       | Finite number from 2 to 32 CSS pixels       | `8`          | `data-size`       |
| `foreground` | Six-digit hex RGB, e.g. `"#111111"`         | `"#111111"`  | `data-foreground` |
| `background` | Six-digit hex RGB, e.g. `"#ffffff"`         | `"#ffffff"`  | `data-background` |
| `easing`     | `"linear"`, `"ease-out"`, `"ease-in-out"`   | `"ease-out"` | `data-easing`     |

### Triggers

- **`scroll`**: Initialize and play once when the image reaches approximately 10% viewport intersection. Large images may trigger on any positive intersection. If `IntersectionObserver` is unavailable, Dotbloom uses image-load behavior.
- **`hover`**: Initialize when the image enters the viewport, play on pointer enter, and reverse on pointer leave. It only activates on devices reporting a fine hover-capable pointer; otherwise the native image remains visible.
- **`load`**: Play after image readiness and successful rendering, regardless of viewport position.
- **`manual`**: Does not autoplay. Use the controller methods to play, reverse, or set progress.

Choose the trigger in JavaScript:

```ts
const hoverController = reveal(image, {
  effect: "dither",
  trigger: "hover",
  size: 6,
  duration: 700,
});
```

Or choose it in HTML and initialize explicitly:

```html
<img
  src="/images/gallery.jpg"
  alt="A forest path"
  data-reveal="dither"
  data-trigger="load"
/>
```

```ts
import { init } from "dotbloom";

const galleryControllers = init();
```

### Initializing dynamically-added images

`init(root)` scans a subtree for matching images and also includes `root` if it
is itself an `<img data-reveal>`:

```ts
import { init } from "dotbloom";

const gallery = document.querySelector("#gallery");
if (!gallery) throw new Error("Missing gallery");

// Call after adding images with data-reveal to this container.
const newControllers = init(gallery);
```

Keep the returned controllers if the host later removes those images, and call
`destroy()` as part of the host's cleanup.

Initialization happens after JavaScript runs, so a native photo may be visible before the effect is ready. For scroll-triggered images this can also happen while the image is waiting to enter the viewport.

## React and Next.js

Use the core API from a client component. Initialize after mount, keep the image in a dedicated positioned container, and destroy the controller during cleanup. Reinitialize if the source or options change.

```tsx
"use client";

import { useEffect, useRef } from "react";
import { reveal } from "dotbloom";
import type { RevealController } from "dotbloom";

export function RevealedImage({ src, alt }: { src: string; alt: string }) {
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;

    const controller: RevealController = reveal(image, {
      effect: "halftone",
      trigger: "scroll",
    });

    return () => controller.destroy();
  }, [src]);

  return (
    <div className="image-frame">
      <img ref={imageRef} src={src} alt={alt} />
    </div>
  );
}
```

The package is intended to be import-safe during server rendering; DOM work occurs when the API is called. Do not call `reveal()` during server rendering. `init()` without a browser document returns `[]`.

## Browser behavior and limitations

- Rendering uses WebGL 1. If WebGL is unavailable, shader or texture setup fails, or the image layout is unsupported, the original image stays visible.
- Cross-origin images require the host to set `crossorigin` before the image loads and the image server to send compatible CORS headers. Dotbloom does not reload, proxy, or change the image source.
- If `prefers-reduced-motion: reduce` is active or becomes active, Dotbloom removes the effect and leaves the native image visible for that controller's lifetime.
- On WebGL context loss, Dotbloom falls back to the native image; it does not attempt context restoration.
- Resize changes redraw an active renderer. Source changes after initialization are not watched; destroy and reinitialize after changing the image source.
- Hosts should call `destroy()` when removing an image. Dotbloom does not install a global mutation observer.
- The project targets modern browsers with WebGL 1 available. Compatibility across all devices and GPUs is not guaranteed.

## License

This project is licensed under the [MIT License](./LICENSE).
