import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// Camera barcode reader. Loads the decoder only in the browser after the user opens it.
export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!open) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
          if (result && !cancelled) {
            cancelled = true;
            navigator.vibrate?.(80);
            onDetected(result.getText());
            setOpen(false);
          }
        });
        stop = () => controls.stop();
      } catch {
        setError("Não foi possível acessar a câmera. Digite o código manualmente.");
      }
    })();
    return () => { cancelled = true; stop?.(); };
  }, [open, onDetected]);

  if (!open) return (
    <Button type="button" variant="outline" onClick={() => { setError(null); setOpen(true); }}>
      <Camera /> Câmera
    </Button>
  );
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-foreground">
      <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-xl border-4 border-accent" />
      {error && <p className="absolute inset-x-4 top-6 rounded-lg bg-destructive p-3 text-center text-destructive-foreground">{error}</p>}
      <Button className="absolute bottom-8 left-1/2 -translate-x-1/2" size="lg" variant="accent" onClick={() => setOpen(false)}><X /> Fechar</Button>
    </div>
  );
}
