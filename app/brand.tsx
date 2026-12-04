import Link from "next/link";

export function Brand({ href }: { href: string }) {
  return <Link className="brand" href={href} aria-label="Prognosys ERP home">
    <span className="brand-mark" aria-hidden>P</span>
    <span>Prognosys<small>Operations ERP</small></span>
  </Link>;
}
