"use client";

import { useRef } from "react";

type AutoFocusEvent = Event;

/**
 * Returns focus to the element that opened a Radix dialog when it closes. Radix restores focus only to its own
 * Trigger component; dialogs opened from a table row button or a menu item (controlled with `open`) would otherwise
 * leave focus on <body>. Pass the handlers to DialogContent / AlertDialogContent; the caller's handlers still run.
 */
export function useReturnFocus(
  onOpenAutoFocus?: (event: AutoFocusEvent) => void,
  onCloseAutoFocus?: (event: AutoFocusEvent) => void,
) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus(event: AutoFocusEvent) {
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event: AutoFocusEvent) {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const target = opener.current;
      if (target?.isConnected) {
        event.preventDefault();
        target.focus();
      }
    },
  };
}
