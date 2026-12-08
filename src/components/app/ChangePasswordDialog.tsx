import { useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { setMyLoginPhone } from "@/lib/phone-auth.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const savePhone = useServerFn(setMyLoginPhone);
  async function submitPhone(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await savePhone({ data: { phone } }); toast.success("Telefone de login salvo. Agora você pode entrar com ele."); setPhone(""); }
    catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: next, current_password: current } as never);
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Senha alterada"); setOpen(false); setCurrent(""); setNext("");
  }
  return (
    <>
      <button onClick={() => setOpen(true)} className="mt-1 flex items-center gap-1 text-xs underline-offset-2 opacity-80 hover:underline">
        <KeyRound className="size-3" /> Minha senha e telefone
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Minha senha e telefone</DialogTitle></DialogHeader>
          <form onSubmit={submitPhone} className="space-y-3 border-b pb-4">
            <div className="space-y-1.5"><Label htmlFor="cp-phone">Telefone para entrar</Label><Input id="cp-phone" required placeholder="(11) 99999-8888" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            <div className="flex justify-end"><Button type="submit" variant="outline" disabled={busy}>Salvar telefone</Button></div>
          </form>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="cp-cur">Senha atual</Label><Input id="cp-cur" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="cp-new">Nova senha (mín. 6)</Label><Input id="cp-new" type="password" required minLength={6} value={next} onChange={(e) => setNext(e.target.value)} /></div>
            <div className="flex justify-end"><Button type="submit" disabled={busy}>Salvar</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
