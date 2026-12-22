"use client";

import { createContext, useContext, type ReactNode } from "react";
import { PHOTOS, type PhotoInfo } from "@/lib/photos";

export type PhotoProps = { photo: PhotoInfo; sizes: string; priority?: boolean; className?: string };

/** Next.js serves files through next/image; the standalone page reads them from itself. */
const PhotoContext = createContext<(props: PhotoProps) => ReactNode>(() => null);
export const PhotoProvider = PhotoContext.Provider;

export function Photo({ index, ...props }: Omit<PhotoProps, "photo"> & { index: number }) {
  const renderPhoto = useContext(PhotoContext);
  return renderPhoto({ photo: PHOTOS[index], ...props });
}
