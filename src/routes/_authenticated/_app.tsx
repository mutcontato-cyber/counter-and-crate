import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { companyQuery } from "@/hooks/use-company";
import { AppShell } from "@/components/app/AppShell";

export const Route = createFileRoute("/_authenticated/_app")({
  beforeLoad: async ({ context }) => {
    const ctx = await context.queryClient.ensureQueryData(companyQuery);
    if (!ctx.company_id) throw redirect({ to: "/onboarding" });
    if (!ctx.active) throw redirect({ to: "/onboarding" });
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
