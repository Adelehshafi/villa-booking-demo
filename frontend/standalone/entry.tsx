import { useState, useSyncExternalStore } from "react";
import { LanguageRoot } from "@/components/language-root";
import { PhotoProvider, showPreview, type PhotoProps } from "@/components/photo";
import { VillaPage } from "@/components/villa-page";
import { marketOf } from "@/lib/market";
import { createSimulator } from "@/lib/api/simulator";

const urls = new Map<string, string>();

/** Photos sit once in the page as base64 and become blob URLs when first shown. */
function photoUrl(file: string): string {
  let url = urls.get(file);
  if (!url) {
    const data = document.getElementById(`photo-${file}`)?.textContent ?? "";
    url = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], { type: "image/webp" }));
    urls.set(file, url);
  }
  return url;
}

const never = () => () => {};

function EmbeddedPhoto({ photo, className }: PhotoProps) {
  // The server HTML and the first client render both use the tiny preview, so hydration matches.
  const src = useSyncExternalStore(never, () => photoUrl(photo.file), () => photo.blur);
  // eslint-disable-next-line @next/next/no-img-element -- next/image does not exist outside Next.js
  return <img src={src} alt={photo.alt} width={photo.width} height={photo.height} decoding="async" onError={showPreview(photo)} className={className} />;
}

const renderPhoto = (props: PhotoProps) => <EmbeddedPhoto {...props} />;

export function App() {
  const [simulator] = useState(() => createSimulator({ market: () => marketOf(true) }));
  return (
    <LanguageRoot>
      <PhotoProvider value={renderPhoto}>
        <VillaPage transport={simulator.transport} simulator={simulator} />
      </PhotoProvider>
    </LanguageRoot>
  );
}
