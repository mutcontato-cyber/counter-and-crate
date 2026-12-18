import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { companyAddressLine, parseCompanyInfo } from "@/lib/company-info";
import { maskCnpj } from "@/lib/input-masks";
import { brl, dt, qty } from "@/lib/format";
import { PAY_LABELS, type PayMethod } from "@/lib/pdv";
import type { PdvData } from "@/lib/pdv-queries";
export function Receipt({
  sale,
  company,
  operator,
}: {
  sale: PdvData["sales"][number];
  company: string;
  operator: string;
}) {
  const info = useQuery({
    queryKey: ["receipt-company", sale.company_id, sale.store_id],
    queryFn: async () => {
      const [companyRow, profile, store] = await Promise.all([
        supabase.from("companies").select("name, cnpj").eq("id", sale.company_id).maybeSingle(),
        supabase
          .from("company_business_profiles")
          .select("feature_overrides")
          .eq("company_id", sale.company_id)
          .maybeSingle(),
        supabase.from("stores").select("name, address").eq("id", sale.store_id).maybeSingle(),
      ]);
      return {
        cnpj: companyRow.data?.cnpj ?? null,
        info: parseCompanyInfo(profile.data?.feature_overrides),
        storeName: store.data?.name ?? null,
        storeAddress: store.data?.address ?? null,
      };
    },
  });
  const data = info.data;
  const addressLine = data ? companyAddressLine(data.info, data.storeAddress) : "";
  return (
    <article
      className="pdv-receipt mx-auto max-w-sm bg-card p-5 font-mono text-xs"
      data-testid="pdv-receipt"
    >
      <h2 className="text-center text-lg font-bold">{data?.info.tradeName || company}</h2>
      {data?.info.tradeName && data.info.tradeName !== company && (
        <p className="text-center">{company}</p>
      )}
      {data?.cnpj && <p className="text-center">CNPJ: {maskCnpj(data.cnpj)}</p>}
      {data?.info.stateRegistration && (
        <p className="text-center">IE: {data.info.stateRegistration}</p>
      )}
      {addressLine && <p className="text-center">{addressLine}</p>}
      {(data?.info.phone || data?.info.email) && (
        <p className="text-center">
          {[data.info.phone, data.info.email].filter(Boolean).join(" · ")}
        </p>
      )}
      {data?.storeName && <p className="text-center">{data.storeName}</p>}
      <p className="mt-2 text-center">MutPDV · Comprovante não fiscal</p>
      <div className="my-4 border-y border-dashed py-3">
        <p>Venda: {sale.id.slice(0, 8).toUpperCase()}</p>
        <p>{dt(sale.finalized_at)}</p>
        <p>Operador: {operator}</p>
        <p>Status: {sale.status}</p>
      </div>
      <div className="mb-3">{Object.entries(sale.commercial_context as Record<string,unknown>).filter(([key,value])=>value&&(key.endsWith("_name")||key==="notes"||key==="measurement")).map(([key,value])=><p key={key}>{({customer_name:"Cliente",professional_name:"Profissional",vehicle_name:"Veículo",pet_name:"Animal",appointment_name:"Agendamento",work_order_name:"Ordem de serviço",notes:"Observações",measurement:"Medida"} as Record<string,string>)[key]??key}: {String(value)}</p>)}</div>
      {!!(sale.commercial_context as Record<string,unknown>)["credit_due_date"] && <p className="mb-3 font-bold">Vencimento do fiado: {new Date(String((sale.commercial_context as Record<string,unknown>)["credit_due_date"])+"T12:00:00").toLocaleDateString("pt-BR")}</p>}
      {sale.sale_items.map((item) => (
        <div key={item.id} className="mb-3">
          <p className="font-bold">{item.description}</p>
          <div className="flex justify-between">
            <span>
              {qty(item.quantity)} × {brl(item.unit_price)}
            </span>
            <span>{brl(item.total)}</span>
          </div>
        </div>
      ))}
      <dl className="space-y-1 border-t border-dashed pt-3">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>{brl(sale.subtotal)}</dd>
        </div>
        {sale.discount > 0 && (
          <div className="flex justify-between">
            <dt>Desconto</dt>
            <dd>− {brl(sale.discount)}</dd>
          </div>
        )}
        {sale.surcharge > 0 && (
          <div className="flex justify-between">
            <dt>Acréscimo</dt>
            <dd>{brl(sale.surcharge)}</dd>
          </div>
        )}
        <div className="flex justify-between text-lg font-bold">
          <dt>Total</dt>
          <dd>{brl(sale.total)}</dd>
        </div>
      </dl>
      <div className="my-3 border-y border-dashed py-3">
        {sale.sale_payments.map((pay) => (
          <div key={pay.id} className="flex justify-between">
            <span>{PAY_LABELS[pay.method as PayMethod] ?? pay.method}</span>
            <span>{brl(pay.amount)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between font-bold">
          <span>Troco</span>
          <span>{brl(sale.sale_payments.reduce((n, p) => n + p.change_amount, 0))}</span>
        </div>
      </div>
      <p className="text-center">Obrigado pela preferência!</p>
      <p className="mt-3 text-center text-[10px]">
        Pagamentos eletrônicos registrados manualmente.
        <br />
        Este documento não substitui a nota fiscal.
      </p>
    </article>
  );
}
