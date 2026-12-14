import type { DemoDataMode } from "@demo/types";

let currentDataMode: DemoDataMode = "inMemory";
let isWorkerStarted = false;
let startPromise: Promise<{ enabled: boolean; reason?: string }> | null = null;

export function getDataMode(): DemoDataMode {
  return currentDataMode;
}

export function setDataMode(nextMode: DemoDataMode): void {
  currentDataMode = nextMode;
}

export async function stopMswMode(): Promise<void> {
  if (!isWorkerStarted) {
    return;
  }

  try {
    const { worker } = await import("../../mocks/browser");
    worker.stop();
  } finally {
    isWorkerStarted = false;
    startPromise = null;
  }
}

export function ensureMswMode(): Promise<{
  enabled: boolean;
  reason?: string;
}> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve({
      enabled: false,
      reason: "Service workers are not available in this environment.",
    });
  }

  if (isWorkerStarted) {
    return Promise.resolve({ enabled: true });
  }

  if (startPromise) {
    return startPromise;
  }

  startPromise = (async () => {
    try {
      const { worker } = await import("../../mocks/browser");

      await worker.start({
        onUnhandledFrame: "bypass",
        serviceWorker: {
          url: "/mockServiceWorker.js",
        },
      });

      isWorkerStarted = true;
      return { enabled: true };
    } catch (error) {
      return {
        enabled: false,
        reason: error instanceof Error ? error.message : String(error),
      };
    } finally {
      startPromise = null;
    }
  })();

  return startPromise;
}
