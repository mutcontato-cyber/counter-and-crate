import logoOnLight from "@/assets/mutpdv-logo.png.asset.json";
import logoOnDark from "@/assets/mutpdv-logo-light.png.asset.json";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
  /** Superfície onde o logotipo vai aparecer: "dark" para fundos escuros (menu lateral, capa de entrada). */
  surface?: "light" | "dark";
  /** Altura em pixels; a largura acompanha a proporção do logotipo. */
  height?: number;
  className?: string;
};

export function BrandLogo({ surface = "light", height = 32, className }: BrandLogoProps) {
  return (
    <img
      src={surface === "dark" ? logoOnDark.url : logoOnLight.url}
      alt="MutPDV"
      width={900}
      height={276}
      style={{ height }}
      className={cn("w-auto shrink-0", className)}
    />
  );
}
