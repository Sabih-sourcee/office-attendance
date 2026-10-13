"use client";

import Link from "next/link";

type Props = {
  href: string;
  label: string;
};

export function CornerNav({ href, label }: Props) {
  return (
    <Link href={href} className="corner-nav" aria-label={label}>
      {label}
    </Link>
  );
}
