import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { categoriesQuery, suppliersQuery } from "@/lib/queries";
import { ProductEditor } from "@/components/app/ProductEditor";

export const Route = createFileRoute("/_authenticated/_app/produtos/novo")({
  head: () => ({ meta: [{ title: "Novo produto — Gôndola" }, { name: "description", content: "Cadastre um produto com preço, dados fiscais e foto." }, { property: "og:title", content: "Novo produto — Gôndola" }, { property: "og:description", content: "Cadastro de produto, classificação fiscal e foto." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  loader: async ({ context }) => {
    const company = await context.queryClient.ensureQueryData(companyQuery);
    if (!company.company_id) return;
    await Promise.all([context.queryClient.ensureQueryData(categoriesQuery(company.company_id)), context.queryClient.ensureQueryData(suppliersQuery(company.company_id))]);
  },
  component: NewProduct,
});
function NewProduct() {
  const company = useCompany();
  const categories = useSuspenseQuery(categoriesQuery(company.company_id));
  const suppliers = useSuspenseQuery(suppliersQuery(company.company_id));
  return <ProductEditor categories={categories.data} suppliers={suppliers.data} />;
}
