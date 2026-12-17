import { cn } from "@/lib/utils";

type ShotProps = { src: string; alt: string; caption?: string; eager?: boolean; className?: string };

/** Captura real de tela do sistema, sempre na proporção original (16:10). */
export function Shot({ src, alt, caption, eager = false, className }: ShotProps) {
  return (
    <figure className={cn("min-w-0", className)}>
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <img
          src={src}
          alt={alt}
          width={1920}
          height={1200}
          {...(eager ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
          decoding="async"
          className="block h-auto w-full"
        />
      </div>
      {caption && <figcaption className="mt-3 text-sm text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

/** Captura real da tela no celular (390 × 844). */
export function PhoneShot({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[1.75rem] border-4 border-foreground bg-card shadow-card", className)}>
      <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" className="block h-auto w-full" />
    </div>
  );
}
