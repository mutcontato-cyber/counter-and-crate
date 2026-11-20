import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { TAX_SOURCE, parseTaxClassifications, searchTaxClassifications, type TaxClassification } from "./tax-classification";

let cache: { entries: TaxClassification[]; expires: number } | undefined;
let pending: Promise<TaxClassification[]> | undefined;
async function load() {
  if (cache && cache.expires > Date.now()) return cache.entries;
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch(TAX_SOURCE, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error("Fonte oficial de CBS/IBS indisponível.");
    const entries = parseTaxClassifications(await response.text());
    cache = { entries, expires: Date.now() + 3600000 };
    return entries;
  })();
  try { return await pending; } finally { pending = undefined; }
}
export const findTaxClassifications = createServerFn({ method: "GET" })
  .inputValidator(z.object({ query: z.string().trim().max(120) }))
  .handler(async ({ data }) => ({ entries: searchTaxClassifications(await load(), data.query), source: TAX_SOURCE }));