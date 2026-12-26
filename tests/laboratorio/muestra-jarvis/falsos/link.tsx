import React from "react";
import { irA } from "./navigation";

type Props = React.ComponentPropsWithoutRef<"a"> & { href: string; prefetch?: boolean; scroll?: boolean; replace?: boolean };
export default function Link({ href, prefetch: _p, scroll: _s, replace: _r, onClick, ...resto }: Props) {
  return (
    <a
      href={href}
      {...resto}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
        irA(href);
      }}
    />
  );
}
