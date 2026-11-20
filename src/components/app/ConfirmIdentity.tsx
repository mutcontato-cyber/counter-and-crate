import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

// Re-authentication before a sensitive approval. Password accounts must re-enter the password;
// accounts that sign in with Google confirm a fresh session instead.
export function useConfirmIdentity() {
  const [pending, setPending] = useState<{ resolve: (ok: boolean) => void } | null>(null);
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"password" | "oauth">("password");

  async function confirm(): Promise<boolean> {
    const { data } = await supabase.auth.getUser();
    const hasPassword = data.user?.identities?.some((i) => i.provider === "email") ?? false;
    setMode(hasPassword ? "password" : "oauth");
    setPwd("");
    return new Promise((resolve) => setPending({ resolve }));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { data } = await supabase.auth.getUser();
    if (mode === "password") {
      const { error } = await supabase.auth.signInWithPassword({ email: data.user!.email!, password: pwd });
      setBusy(false);
      if (error) { toast.error("Senha incorreta"); return; }
    } else {
      const last = data.user?.last_sign_in_at ? new Date(data.user.last_sign_in_at).getTime() : 0;
      setBusy(false);
      if (Date.now() - last > 12 * 3600_000) { toast.error("Sessão antiga. Saia e entre novamente para aprovar."); return; }
    }
    pending?.resolve(true); setPending(null);
  }
  const dialog = (
    <Dialog open={!!pending} onOpenChange={(o) => { if (!o) { pending?.resolve(false); setPending(null); } }}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Confirme sua identidade</DialogTitle>
          <DialogDescription>{mode === "password" ? "Digite sua senha para autorizar esta operação." : "Confirme que é você para autorizar."}</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {mode === "password" && <Input type="password" autoFocus required value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Senha" />}
          <Button type="submit" className="w-full" disabled={busy}>Confirmar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
  return { confirm, dialog };
}
