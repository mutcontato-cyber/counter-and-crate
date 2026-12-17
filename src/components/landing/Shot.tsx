import { cn } from "@/lib/utils";

type ShotProps = { src: string; alt: string; eager?: boolean; className?: string };

/** Captura real de tela do sistema, sempre na proporção original (16:10). */
export function Shot({ src, alt, eager = false, className }: ShotProps) {
  return (
    <div className={cn("min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-card", className)}>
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
  );
}
