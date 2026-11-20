import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { categoriesQuery, suppliersQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { ProductEditor } from "@/components/app/ProductEditor";

const productQuery = (companyId: string, id: string) => queryOptions({ queryKey: ["product", id, companyId], queryFn: async () => {
  const { data, error } = await supabase.from("products").select("*").eq("company_id", companyId).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw notFound();
  return data;
} });
const costQuery = (companyId: string, id: string, owner: boolean) => queryOptions({ queryKey: ["product-cost", id, companyId, owner], queryFn: async () => {
  if (!owner) return null;
  const { data, error } = await supabase.from("product_costs").select("cost").eq("company_id", companyId).eq("product_id", id).maybeSingle();
  if (error) throw error;
  return data?.cost ?? null;
} });
export const Route = createFileRoute("/_authenticated/_app/produtos/$id")({
  head: () => ({ meta: [{ title: "Editar produto — Gôndola" }, { name: "description", content: "Atualize dados, preço, classificação fiscal e foto do produto." }, { property: "og:title", content: "Editar produto — Gôndola" }, { property: "og:description", content: "Edição de cadastro e dados fiscais do produto." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  loader: async ({ context, params }) => {
    const company = await context.queryClient.ensureQueryData(companyQuery);
    if (!company.company_id) return;
    await Promise.all([context.queryClient.ensureQueryData(productQuery(company.company_id, params.id)), context.queryClient.ensureQueryData(costQuery(company.company_id, params.id, can(company.roles, "manage_master"))), context.queryClient.ensureQueryData(categoriesQuery(company.company_id)), context.queryClient.ensureQueryData(suppliersQuery(company.company_id))]);
  },
  component: EditProduct,
});
function EditProduct() {
  const company = useCompany();
  const { id } = Route.useParams();
  const product = useSuspenseQuery(productQuery(company.company_id, id));
  const cost = useSuspenseQuery(costQuery(company.company_id, id, can(company.roles, "manage_master")));
  const categories = useSuspenseQuery(categoriesQuery(company.company_id));
  const suppliers = useSuspenseQuery(suppliersQuery(company.company_id));
  return <ProductEditor key={`${id}-${product.data.photo_path}-${product.data.sale_price}`} product={product.data} cost={cost.data ?? undefined} categories={categories.data} suppliers={suppliers.data} />;
}
