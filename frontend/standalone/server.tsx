import { renderToString } from "react-dom/server";
import { HEAD_SCRIPT } from "@/lib/lang";
import { SAMPLE_PROPERTY } from "@/lib/sample-property";
import { pageMeta, structuredData } from "@/lib/seo";
import { PHOTOS } from "@/lib/photos";
import { App } from "./entry";

export const render = () => renderToString(<App />);
export const meta = pageMeta();
export const headScript = HEAD_SCRIPT;
export const jsonLd = (url: string) => structuredData(SAMPLE_PROPERTY, url);
export const files = PHOTOS.map((photo) => photo.file);
