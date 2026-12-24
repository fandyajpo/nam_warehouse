"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const UPDATE_TOAST_ID = "pwa-update";

/**
 * Registers the service worker in production builds. When a new version is
 * installed, it waits until the user clicks "Reload" before taking over.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let reloadRequested = false;

    function handleControllerChange() {
      if (!reloadRequested) return;
      reloadRequested = false;
      window.location.reload();
    }

    let registration: ServiceWorkerRegistration | null = null;

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void registration?.update().catch(() => undefined);
      }
    }

    function promptUpdate(worker: ServiceWorker | null | undefined) {
      if (!worker || !navigator.serviceWorker.controller) return;
      toast.info("A new version of QCMS is ready.", {
        id: UPDATE_TOAST_ID,
        duration: Number.POSITIVE_INFINITY,
        action: {
          label: "Reload",
          onClick: () => {
            reloadRequested = true;
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    }

    async function register() {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", {
          updateViaCache: "none",
        });
        const current = registration;

        promptUpdate(current.waiting);

        current.addEventListener("updatefound", () => {
          const installing = current.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed") promptUpdate(installing);
          });
        });

        navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
        document.addEventListener("visibilitychange", handleVisibilityChange);
      } catch (error) {
        console.error("[pwa] service worker registration failed", error);
      }
    }

    void register();

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return null;
}
