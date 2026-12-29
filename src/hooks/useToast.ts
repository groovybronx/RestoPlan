import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastAction, ToastState, ToastType } from "../types";

export type ShowToast = (
  message: string,
  type?: ToastType,
  action?: ToastAction,
) => void;

const DEFAULT_DURATION_MS = 3200;
const ACTION_DURATION_MS = 7000;

export function useToast(): { toast: ToastState | null; showToast: ShowToast } {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback<ShowToast>(
    (message, type = "success", action) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast({ message, type, action });
      timerRef.current = setTimeout(
        () => setToast(null),
        action ? ACTION_DURATION_MS : DEFAULT_DURATION_MS,
      );
    },
    [],
  );

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  return { toast, showToast };
}
