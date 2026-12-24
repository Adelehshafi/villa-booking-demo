"use client";

import Image from "next/image";
import { useState } from "react";
import { browserTransport } from "@/lib/api/client";
import { createSimulator } from "@/lib/api/simulator";
import { marketOf } from "@/lib/market";
import { LanguageRoot } from "./language-root";
import { PhotoProvider, showPreview, type PhotoProps } from "./photo";
import { VillaPage } from "./villa-page";

function NextPhoto({ photo, sizes, priority, className }: PhotoProps) {
  return <Image src={`/photos/${photo.file}`} alt={photo.alt} fill sizes={sizes} preload={priority} placeholder="blur" blurDataURL={photo.blur} onError={showPreview(photo)} className={className} />;
}

const renderPhoto = (props: PhotoProps) => <NextPhoto {...props} />;

/** `live` talks to Laravel through the rewrites in next.config.ts. */
export function NextVilla({ live }: { live: boolean }) {
  const [simulator] = useState(() => (live ? null : createSimulator({ market: () => marketOf(true) })));
  return (
    <LanguageRoot>
      <PhotoProvider value={renderPhoto}>
        <VillaPage transport={simulator?.transport ?? browserTransport} simulator={simulator} />
      </PhotoProvider>
    </LanguageRoot>
  );
}
