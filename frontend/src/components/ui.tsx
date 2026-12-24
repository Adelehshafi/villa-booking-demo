"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { T } from "@/lib/lang";

const VARIANTS = {
  primary: "bg-pine text-on-pine hover:bg-pine-deep",
  outline: "border border-line bg-surface text-ink hover:border-pine hover:text-pine",
  ghost: "text-pine hover:bg-pine-soft",
} as const;

export function Button({ variant = "primary", className = "", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

/** Native <dialog>: focus trap, Escape and top layer come from the browser. */
export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl bg-surface p-0 text-ink shadow-lift open:animate-rise max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
    >
      {open && (
        <>
          <header className="screen-only sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface/95 px-5 py-3 backdrop-blur">
            <h2 className="text-base font-bold">{title}</h2>
            <button type="button" onClick={onClose} aria-label={T("Close", "بستن")} className="grid size-11 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink">
              <X className="size-5" aria-hidden />
            </button>
          </header>
          <div className="p-5">{children}</div>
        </>
      )}
    </dialog>
  );
}

export function Field({ label, error, hint, children, id }: { label: string; error?: string; hint?: string; children: ReactNode; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-note`} className="mt-1 text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** 16px text keeps iOS from zooming into the field. */
export const inputClass =
  "h-12 w-full rounded-xl border border-line bg-surface px-3 text-base outline-none transition-colors placeholder:text-muted/70 focus:border-pine focus:ring-2 focus:ring-pine/20 aria-invalid:border-danger";
