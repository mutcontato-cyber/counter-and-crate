import { useQuery } from "@tanstack/react-query";
import { ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function ProductPhoto({ path, description, preview, large = false }: { path?: string | null | undefined; description: string; preview?: string | undefined; large?: boolean }) {
  const photo = useQuery({
    queryKey: ["product-photo", path], enabled: !!path && !preview, staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      if (!path) return null;
      const { data, error } = await supabase.storage.from("product-photos").createSignedUrl(path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  const source = preview || photo.data;
  return <div className={`${large ? "aspect-square w-full max-w-64" : "size-12"} flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted`}>
    {source ? <img src={source} alt={description || "Foto do produto"} className="h-full w-full object-contain" /> : <ImageIcon className={`${large ? "size-12" : "size-5"} text-muted-foreground`} />}
  </div>;
}
