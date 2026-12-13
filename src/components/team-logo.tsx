import { Shield } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

interface TeamLogoProps {
  src: string;
  name: string;
  className?: string;
  eager?: boolean;
}

export function TeamLogo({ src, name, className, eager = false }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        className={cn("flex items-center justify-center rounded-full bg-muted text-muted-foreground", className)}
        role="img"
        aria-label={`Logo indisponible : ${name}`}
      >
        <Shield className="h-1/2 w-1/2" aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={`Logo de ${name}`}
      className={cn("object-contain", className)}
      loading={eager ? "eager" : "lazy"}
      onError={() => setFailed(true)}
    />
  );
}
