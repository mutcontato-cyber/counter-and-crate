import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { companyQuery } from "@/hooks/use-company";
import { AppShell } from "@/components/app/AppShell";
import { hasPanelAccess, operationalHome } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/_app")({
  beforeLoad: async ({ context }) => {
    const ctx = await context.queryClient.ensureQueryData(companyQuery);
    if (!ctx.company_id) throw redirect({ to: "/onboarding" });
    if (!ctx.active) throw redirect({ to: "/onboarding" });
    // Cashiers and checkers never reach the admin panel; data access is also enforced by RLS/RPCs.
    if (!hasPanelAccess(ctx.roles)) {
      const home = operationalHome(ctx.roles);
      if (home) throw redirect({ to: home });
      throw redirect({ to: "/onboarding" });
    }
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
