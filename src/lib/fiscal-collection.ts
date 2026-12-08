import type { FiscalStatus } from './fiscal-connector';
/** Sequential distribution only. Never reset the cursor, bypass cooldown or send events. */
export async function collectAvailableInvoices(call: (action: 'query' | 'pending') => Promise<FiscalStatus>, action: 'query' | 'pending', now = () => Date.now()): Promise<FiscalStatus> {
  let result = await call(action), imported = result.imported ?? 0;
  const errors = [...(result.errors ?? [])];
  for (;;) {
    if (errors.length || !result.registered) break;
    const pending = result.pending ?? 0;
    const nextAction = pending > 0 ? 'pending' : action === 'query' && result.nextAt !== undefined && result.nextAt <= now() ? 'query' : null;
    if (!nextAction) break;
    const previous = result;
    result = await call(nextAction);
    imported += result.imported ?? 0;
    errors.push(...(result.errors ?? []));
    if (nextAction === 'pending' && (result.pending ?? 0) >= pending && !result.imported) break;
    if (nextAction === 'query' && result.nsu === previous.nsu && !(result.pending ?? 0)) break;
  }
  return { ...result, imported, errors };
}
