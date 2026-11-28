"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { ROLE_LABELS } from "@/lib/types";

const LINKS = [
  { href: "/", label: "Assets" },
  { href: "/concepten", label: "Game-concepten" },
  { href: "/leden", label: "Leden" },
];

export default function Header() {
  const path = usePathname();
  const { session, role, signOut } = useAuth();
  const isOn = (href: string) =>
    href === "/" ? path === "/" || path.startsWith("/asset") : path.startsWith(href);
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <span className="logo" aria-hidden="true" />
        Asset Vault
      </Link>
      <nav className="nav" aria-label="Hoofdmenu">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={isOn(l.href) ? "on" : undefined}>
            {l.label}
          </Link>
        ))}
      </nav>
      {session && (
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span className="muted">
            {session.user.email}
            {role && <> · {ROLE_LABELS[role]}</>}
          </span>
          <button type="button" className="btn small" onClick={signOut}>Uitloggen</button>
        </div>
      )}
    </header>
  );
}
