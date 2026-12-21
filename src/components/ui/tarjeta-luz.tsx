import Link from "next/link";

/** El acceso ocupa la tarjeta entera. El foco y la elevación son los de la familia común. */
export function TarjetaLuz({
  href,
  etiquetaEnlace,
  className = "",
  style,
  children,
}: {
  href: string;
  etiquetaEnlace?: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <Link prefetch={false}
      href={href}
      aria-label={etiquetaEnlace}
      style={style}
      className={`tarjeta-luz ${className}`}
    >
      {children}
    </Link>
  );
}
