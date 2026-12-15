"use client";
import { useEffect, useRef } from "react";

export function Drawer({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", key);
  }, [open, onClose]);
  return (
    <>
      <div className={`scrim${open ? " on" : ""}`} onClick={onClose} aria-hidden="true" />
      <aside ref={ref} className={`drawer${open ? " on" : ""}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} aria-hidden={!open}>
        {open ? children : null}
      </aside>
    </>
  );
}
