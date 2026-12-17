import { z } from "zod";

const importedProduct = z
  .object({
    internalCode: z.string().trim().min(1).max(60),
    description: z.string().trim().min(1).max(300),
    barcode: z.string().trim().max(30).nullable(),
    brand: z.string().trim().max(120).nullable(),
    category: z.string().trim().max(120).nullable(),
    cost: z.number().min(0).max(1_000_000).nullable(),
    salePrice: z.number().min(0).max(1_000_000),
    stock: z.number().min(0).max(1_000_000).nullable(),
    active: z.boolean(),
    soldByWeight: z.boolean(),
  })
  .strict();

/**
 * Importação assistida pela equipe MutPDV: o pedido só é aceito assinado pelo
 * servidor do domínio próprio, o mesmo que assina a recuperação de senha.
 * "check" só confere a conta e os conflitos; "import" grava o lote.
 */
export const signedProductImportInput = (value: unknown) =>
  z
    .object({
      email: z.string().trim().toLowerCase().email().max(254),
      mode: z.enum(["check", "import"]),
      importStock: z.boolean(),
      products: z.array(importedProduct).min(1).max(250),
    })
    .strict()
    .parse(value);
