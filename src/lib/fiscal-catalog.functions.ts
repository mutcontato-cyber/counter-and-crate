import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { NCM_SOURCE, parseNcmCatalog, searchNcm, type NcmCatalog } from "@/lib/fiscal-catalog";

let cache: { catalog: NcmCatalog; expires: number } | undefined;
let pending: Promise<NcmCatalog> | undefined;

async function loadOfficialNcm() {
  if (cache && cache.expires > Date.now()) return cache.catalog;
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch(NCM_SOURCE, { signal: AbortSignal.timeout(15000), headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Consulta oficial de NCM indisponível. Tente novamente.");
    const catalog = parseNcmCatalog(await response.json());
    cache = { catalog, expires: Date.now() + 60 * 60 * 1000 };
    return catalog;
  })();
  try { return await pending; } finally { pending = undefined; }
}

// Public read-only government classification data; no company data or credentials.
export const findOfficialNcm = createServerFn({ method: "GET" })
  .inputValidator(z.object({ query: z.string().trim().min(2).max(120) }))
  .handler(async ({ data }) => {
    const catalog = await loadOfficialNcm();
    return { entries: searchNcm(catalog, data.query), updatedAt: catalog.updatedAt, source: NCM_SOURCE };
  });