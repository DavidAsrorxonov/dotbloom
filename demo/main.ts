import { reveal } from "../src";

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing demo element: ${selector}`);
  return element;
}

function requiredImage(example: string): HTMLImageElement {
  const image = document.querySelector<HTMLImageElement>(
    `.stage img[data-example="${example}"]`,
  );
  if (!image) throw new Error(`Missing demo image: ${example}`);
  return image;
}

const progressInput = requiredElement<HTMLInputElement>("#progress");
const replayButton = requiredElement<HTMLButtonElement>("#replay");
const copyCommandButton =
  requiredElement<HTMLButtonElement>("#copy-command");
const copyStatus = requiredElement<HTMLSpanElement>("#copy-status");
const copyLabel = copyCommandButton.querySelector("span");
if (!copyLabel) throw new Error("Missing copy command button label");

let copyResetTimer: number | undefined;

copyCommandButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText("npm i dotbloom");
    copyLabel.textContent = "Copied";
    copyStatus.textContent = "Install command copied to clipboard.";
    copyCommandButton.setAttribute("aria-label", "Install command copied");

    window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      copyLabel.textContent = "Copy";
      copyStatus.textContent = "";
      copyCommandButton.setAttribute("aria-label", "Copy npm install command");
    }, 2000);
  } catch {
    copyStatus.textContent =
      "Couldn't copy. Select the command and copy it manually.";
  }
});

const manualControllers = [
  reveal(requiredImage("halftone"), {
    effect: "halftone",
    trigger: "manual",
  }),
  reveal(requiredImage("dither"), {
    effect: "dither",
    trigger: "manual",
  }),
];

reveal(requiredImage("hover"), {
  effect: "halftone",
  trigger: "hover",
});
reveal(requiredImage("scroll"), {
  effect: "dither",
  trigger: "scroll",
});

let progressFrame: number | null = null;

function stopProgressSync() {
  if (progressFrame !== null) {
    cancelAnimationFrame(progressFrame);
    progressFrame = null;
  }
}

function syncProgress(target: number) {
  stopProgressSync();

  const update = () => {
    progressFrame = null;
    const progress = manualControllers[0].progress;
    progressInput.value = String(progress);

    if (Math.abs(progress - target) > 0.0001) {
      progressFrame = requestAnimationFrame(update);
    }
  };

  progressFrame = requestAnimationFrame(update);
}

progressInput.addEventListener("input", () => {
  stopProgressSync();
  const progress = Number(progressInput.value);
  for (const controller of manualControllers) {
    controller.setProgress(progress);
  }
});

replayButton.addEventListener("click", () => {
  for (const controller of manualControllers) {
    controller.setProgress(0);
    controller.play();
  }
  syncProgress(1);
});
