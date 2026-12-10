import { useEffect } from "react";

// Keeps the screen on while `active`, for example during a tilt block, when
// nobody touches the screen and the phone would otherwise lock.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const wakeLock = (navigator as any).wakeLock;
    if (!active || typeof wakeLock?.request !== "function") return;
    let lock: any = null;
    let cancelled = false;
    const acquire = () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      wakeLock
        .request("screen")
        .then((l: any) => {
          if (cancelled) l.release();
          else lock = l;
        })
        .catch(() => {});
    };
    acquire();
    // The browser releases the lock when the page is hidden.
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      if (lock && !lock.released) lock.release().catch(() => {});
    };
  }, [active]);
}
