"use client";

import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { num } from "@/lib/format";
import { T } from "@/lib/lang";
import { PHOTOS } from "@/lib/photos";
import { Photo } from "./photo";

const MOSAIC = [0, 1, 2, 3, 4];

export function Gallery() {
  const [active, setActive] = useState<number | null>(null);

  return (
    <section aria-label={T("Villa photos", "تصاویر ویلا")} className="relative">
      <div className="grid gap-2 overflow-hidden rounded-2xl sm:h-[27rem] sm:grid-cols-4 sm:grid-rows-2 xl:h-[31rem]">
        {MOSAIC.map((index) => (
          <button
            key={index}
            type="button"
            onClick={() => setActive(index)}
            aria-label={T(`Enlarge: ${PHOTOS[index].alt}`, `بزرگ‌نمایی: ${PHOTOS[index].alt}`)}
            className={`group relative overflow-hidden bg-pine-soft focus-visible:outline-offset-[-4px] ${index === 0 ? "aspect-[4/3] sm:col-span-2 sm:row-span-2 sm:aspect-auto" : "hidden sm:block"}`}
          >
            <Photo
              index={index}
              priority={index === 0}
              sizes={index === 0 ? "(min-width: 640px) 50vw, 100vw" : "25vw"}
              className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setActive(0)}
        className="absolute bottom-3 end-3 flex min-h-11 items-center gap-2 rounded-xl bg-surface/95 px-4 text-sm font-semibold shadow-soft backdrop-blur transition-colors hover:text-pine"
      >
        <Images className="size-4" aria-hidden />
        {T(`View all ${num(PHOTOS.length)} photos`, `مشاهدهٔ هر ${num(PHOTOS.length)} تصویر`)}
      </button>
      {active !== null && <Lightbox index={active} onChange={setActive} onClose={() => setActive(null)} />}
    </section>
  );
}

function Lightbox({ index, onChange, onClose }: { index: number; onChange: (index: number) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  // The next photo is on the right in English and on the left in Persian.
  const next = T("ltr", "rtl") === "rtl" ? -1 : 1;
  const move = (by: number) => onChange((index + by + PHOTOS.length) % PHOTOS.length);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    thumbs.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [index]);

  return (
    <dialog
      ref={dialog}
      aria-label={T("Photo gallery", "گالری تصاویر")}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") move(next);
        if (event.key === "ArrowLeft") move(-next);
      }}
      onTouchStart={(event) => {
        touchX.current = event.touches[0].clientX;
      }}
      onTouchEnd={(event) => {
        const distance = event.changedTouches[0].clientX - (touchX.current ?? 0);
        if (Math.abs(distance) > 50 && !thumbs.current?.contains(event.target as Node)) move(distance > 0 ? -next : next);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-night p-0 text-white open:flex open:flex-col"
    >
      <header className="flex items-center justify-between px-4 py-3">
        <p className="text-sm" aria-live="polite">
          {T(`${num(index + 1)} of ${num(PHOTOS.length)}`, `${num(index + 1)} از ${num(PHOTOS.length)}`)}
          <span className="ms-3 text-white/75">{PHOTOS[index].alt}</span>
        </p>
        <button type="button" onClick={onClose} aria-label={T("Close gallery", "بستن گالری")} className="grid size-11 place-items-center rounded-full hover:bg-white/10">
          <X className="size-6" aria-hidden />
        </button>
      </header>
      <div className="relative min-h-0 flex-1 px-2 sm:px-20">
        <div className="relative size-full">
          <Photo key={index} index={index} sizes="100vw" className="absolute inset-0 size-full object-contain" />
        </div>
        <button type="button" onClick={() => move(-1)} aria-label={T("Previous photo", "تصویر قبلی")} className="absolute end-auto start-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-night/70 hover:bg-white/20">
          <ChevronRight className="size-6 ltr:rotate-180" aria-hidden />
        </button>
        <button type="button" onClick={() => move(1)} aria-label={T("Next photo", "تصویر بعدی")} className="absolute end-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-night/70 hover:bg-white/20">
          <ChevronLeft className="size-6 ltr:rotate-180" aria-hidden />
        </button>
      </div>
      <div ref={thumbs} className="flex gap-2 overflow-x-auto p-3 sm:justify-center">
        {PHOTOS.map((photo, i) => (
          <button
            key={photo.name}
            type="button"
            onClick={() => onChange(i)}
            aria-label={photo.alt}
            aria-current={i === index}
            className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg opacity-50 transition-opacity hover:opacity-100 aria-[current=true]:opacity-100 aria-[current=true]:ring-2 aria-[current=true]:ring-white"
          >
            <Photo index={i} sizes="80px" className="absolute inset-0 size-full object-cover" />
          </button>
        ))}
      </div>
    </dialog>
  );
}
