"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function CatalogNav({ admin = false }: { admin?: boolean }) {
  const pathname = usePathname();
  return (
    admin ? <nav className="catalog-nav" aria-label="Navegación de administrador">
      <Link href="/reviews" aria-current="page">Solicitudes</Link>
    </nav> : <nav className="catalog-nav" aria-label="Navegación de estudiante">
      <Link href="/catalog" aria-current={pathname === "/catalog" || pathname.startsWith("/catalog/") ? "page" : undefined}>
        <span className="catalog-nav-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/catalog.svg" alt="" width="24" height="24" />
        </span>
        Catálogo
      </Link>
      <Link href="/reservations" aria-current={pathname === "/reservations" ? "page" : undefined}>
        <span className="catalog-nav-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/reservations.svg" alt="" width="24" height="24" />
        </span>
        Mis reservas
      </Link>
      <Link href="/notifications" aria-current={pathname === "/notifications" ? "page" : undefined}>Notificaciones</Link>
    </nav>
  );
}
