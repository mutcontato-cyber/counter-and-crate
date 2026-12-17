import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const headers = { "Cache-Control": "no-store" };

/**
 * Mesmo pedido do formulário público "Esqueci minha senha": só dispara o e-mail
 * para o dono da conta e nunca devolve código, link ou se a conta existe.
 */
export const Route = createFileRoute("/api/public/recovery-mail")({
  server: { handlers: { POST: async ({ request }) => {
    if (Number(request.headers.get("content-length") ?? 0) > 1024) return Response.json({ mode: "default" }, { status: 413, headers });
    const { requestRecoveryOperation } = await import("@/lib/recovery-mail.server");
    try {
      const input: unknown = await request.json();
      return Response.json(await requestRecoveryOperation(input, false), { headers });
    } catch (error) {
      if (error instanceof z.ZodError || error instanceof SyntaxError) return Response.json({ mode: "default" }, { status: 400, headers });
      return Response.json({ mode: "default" }, { status: 502, headers });
    }
  } } },
});
