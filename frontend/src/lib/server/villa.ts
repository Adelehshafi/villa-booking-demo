import { cacheLife } from "next/cache";
import { SAMPLE_PROPERTY } from "@/lib/sample-property";
import type { Property } from "@/lib/types";

/** Villa facts for the HTML. Prices and free dates are always read live by the client. */
export async function getVilla(code: string): Promise<Property> {
  "use cache";
  cacheLife("hours");

  const api = process.env.API_URL;
  if (!api) return SAMPLE_PROPERTY;

  const response = await fetch(`${api}/api/v1/properties/${encodeURIComponent(code)}`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Villa ${code} could not be loaded (${response.status})`);
  return ((await response.json()) as { data: Property }).data;
}
