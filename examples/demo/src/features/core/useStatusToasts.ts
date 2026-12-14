import type { DemoToast, DemoToastVariant } from "@demo/types";
import { useCallback, useEffect, useRef, useState } from "react";

const TOAST_TIMEOUT_MS = 3500;

export function useStatusToasts() {
  const [toasts, setToasts] = useState<DemoToast[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }

    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (variant: DemoToastVariant, message: string) => {
      const id = nextIdRef.current++;

      setToasts((current) => [...current, { id, message, variant }]);

      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, TOAST_TIMEOUT_MS);

      timersRef.current.set(id, timerId);
    },
    []
  );

  useEffect(
    () => () => {
      for (const timerId of timersRef.current.values()) {
        window.clearTimeout(timerId);
      }
      timersRef.current.clear();
    },
    []
  );

  return {
    dismissToast,
    pushToast,
    toasts,
  };
}
