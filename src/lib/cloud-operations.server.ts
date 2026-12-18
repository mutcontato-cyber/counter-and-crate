import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import type { BridgeContext } from './cloud-bridge.server';
import * as phoneInputs from './phone-auth.inputs';
import * as employeeInputs from './employees.inputs';
import * as cieloInputs from './cielo.inputs';
import { toPtBr } from './error-pt';
import { recoveryEmailInput } from './recovery-mail.inputs';
import { RECOVERY_PUBLIC_KEY, verifyRecoveryRequest } from './recovery-signature';

const actions = ['recoveryToken', 'signedProductImport', 'signInWithPhone', 'setMyLoginPhone', 'createEmployee', 'changeEmployeeRole', 'resetEmployeeAccess', 'connectCielo', 'cieloCredentialInfo', 'cieloCharge', 'cieloChargeStatus', 'cieloChargeCancel', 'revertDiscount', 'createCustomerAccount', 'parkSale', 'restoreParkedSale', 'listParkedSales', 'registerFiadoTerms', 'settleFiado', 'applyFiadoPrices'] as const;
const envelope = z.object({ action: z.enum(actions), data: z.unknown() }).strict();
const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' };

async function verifyUser(request: Request): Promise<BridgeContext | null> {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return null;
  const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('Serviço de contas não configurado');
  const supabase = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, userId: data.user.id };
}

/** No private reads without a validated user; phone login itself validates the supplied password. */
export async function handleCloudOperations(request: Request): Promise<Response> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'Formato inválido' }, { status: 415, headers });
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: 'Pedido inválido' }, { status: 400, headers });
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const part = await reader.read(); if (part.done) break;
    size += part.value.byteLength;
    if (size > 524288) { await reader.cancel(); return Response.json({ error: 'Pedido muito grande' }, { status: 413, headers }); }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const text = new TextDecoder().decode(bytes);
  let input: z.infer<typeof envelope>;
  try { input = envelope.parse(JSON.parse(text)); }
  catch { return Response.json({ error: 'Pedido inválido' }, { status: 400, headers }); }
  try {
    let result: unknown;
    if (input.action === 'signInWithPhone') {
      const data = phoneInputs.signInWithPhoneInput(input.data);
      const { signInWithPhoneOperation } = await import('./phone-auth.server');
      result = await signInWithPhoneOperation({ data });
    } else if (input.action === 'signedProductImport') {
      // Importação assistida: só o servidor do domínio próprio assina.
      const signed = await verifyRecoveryRequest(RECOVERY_PUBLIC_KEY, text, request.headers.get('x-mutpdv-timestamp') ?? '', request.headers.get('x-mutpdv-signature') ?? '');
      if (!signed) return Response.json({ error: 'Pedido não autorizado' }, { status: 401, headers });
      const { signedProductImportInput } = await import('./product-import.inputs');
      const { signedProductImportOperation } = await import('./product-import.server');
      result = await signedProductImportOperation(signedProductImportInput(input.data));
    } else if (input.action === 'recoveryToken') {
      // Só o servidor do domínio próprio tem a chave que assina este pedido.
      const signed = await verifyRecoveryRequest(RECOVERY_PUBLIC_KEY, text, request.headers.get('x-mutpdv-timestamp') ?? '', request.headers.get('x-mutpdv-signature') ?? '');
      if (!signed) return Response.json({ error: 'Pedido não autorizado' }, { status: 401, headers });
      const { recoveryTokenOperation } = await import('./recovery-mail.server');
      result = await recoveryTokenOperation(recoveryEmailInput(input.data));
    } else {
      const context = await verifyUser(request);
      if (!context) return Response.json({ error: 'Entre na sua conta para continuar' }, { status: 401, headers });
      switch (input.action) {
        case 'setMyLoginPhone': { const op = await import('./phone-auth.server'); result = await op.setMyLoginPhoneOperation({ data: phoneInputs.setMyLoginPhoneInput(input.data), context }); break; }
        case 'createEmployee': { const op = await import('./employees.server'); result = await op.createEmployeeOperation({ data: employeeInputs.createEmployeeInput(input.data), context }); break; }
        case 'changeEmployeeRole': { const op = await import('./employees.server'); result = await op.changeEmployeeRoleOperation({ data: employeeInputs.changeEmployeeRoleInput(input.data), context }); break; }
        case 'resetEmployeeAccess': { const op = await import('./employees.server'); result = await op.resetEmployeeAccessOperation({ data: employeeInputs.resetEmployeeAccessInput(input.data), context }); break; }
        case 'connectCielo': { const op = await import('./cielo.server'); result = await op.connectCieloOperation({ data: cieloInputs.connectCieloInput(input.data), context }); break; }
        case 'cieloCredentialInfo': { const op = await import('./cielo.server'); result = await op.cieloCredentialInfoOperation({ data: cieloInputs.cieloCredentialInfoInput(input.data), context }); break; }
        case 'cieloCharge': { const op = await import('./cielo.server'); result = await op.cieloChargeOperation({ data: cieloInputs.cieloChargeInput(input.data), context }); break; }
        case 'cieloChargeStatus': { const op = await import('./cielo.server'); result = await op.cieloChargeStatusOperation({ data: cieloInputs.cieloChargeStatusInput(input.data), context }); break; }
        case 'cieloChargeCancel': { const op = await import('./cielo.server'); result = await op.cieloChargeCancelOperation({ data: cieloInputs.cieloChargeCancelInput(input.data), context }); break; }
        case 'revertDiscount': { const op = await import('./discount-revert.server'); const inputs = await import('./discount-revert.inputs'); result = await op.revertDiscountOperation({ data: inputs.revertDiscountInput(input.data), context }); break; }
        case 'createCustomerAccount': { const op = await import('./customer-standby.server'); const inputs = await import('./customer-standby.inputs'); result = await op.createCustomerAccountOperation({ data: inputs.createCustomerAccountInput(input.data), context }); break; }
        case 'parkSale': { const op = await import('./customer-standby.server'); const inputs = await import('./customer-standby.inputs'); result = await op.parkSaleOperation({ data: inputs.parkSaleInput(input.data), context }); break; }
        case 'restoreParkedSale': { const op = await import('./customer-standby.server'); const inputs = await import('./customer-standby.inputs'); result = await op.restoreParkedSaleOperation({ data: inputs.restoreParkedSaleInput(input.data), context }); break; }
        case 'listParkedSales': { const op = await import('./customer-standby.server'); const inputs = await import('./customer-standby.inputs'); result = await op.listParkedSalesOperation({ data: inputs.listParkedSalesInput(input.data), context }); break; }
        case 'registerFiadoTerms': { const op = await import('./credit-terms.server'); const inputs = await import('./credit-terms.inputs'); result = await op.registerFiadoTermsOperation({ data: inputs.registerFiadoTermsInput(input.data), context }); break; }
        case 'settleFiado': { const op = await import('./credit-terms.server'); const inputs = await import('./credit-terms.inputs'); result = await op.settleFiadoOperation({ data: inputs.settleFiadoInput(input.data), context }); break; }
        case 'applyFiadoPrices': { const op = await import('./credit-terms.server'); const inputs = await import('./credit-terms.inputs'); result = await op.applyFiadoPricesOperation({ data: inputs.applyFiadoPricesInput(input.data), context }); break; }
      }
    }
    return Response.json({ result }, { headers });
  } catch (error) {
    if (error instanceof z.ZodError) return Response.json({ error: 'Confira as informações preenchidas' }, { status: 400, headers });
    return Response.json({ error: toPtBr(error instanceof Error ? error.message : 'Não foi possível concluir a operação') }, { status: 400, headers });
  }
}
