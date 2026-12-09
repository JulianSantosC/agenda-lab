"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCatalogData } from "./use-catalog-data";

export function CatalogNav({ admin = false, instructor = false }: { admin?: boolean; instructor?: boolean }) {
  const pathname = usePathname();
  const { data: profile } = useCatalogData<{ role?: string }>(admin || instructor ? null : "auth/me");
  const groups = instructor || profile?.role === "instructor";
  const ownReservations = groups ? "/practices" : "/reservations";
  return (
    admin ? <nav className="catalog-nav" aria-label="Navegación de administrador">
      <Link href="/agenda" aria-current={pathname === "/agenda" ? "page" : undefined}>Agenda</Link>
      <Link href="/reviews" aria-current={pathname === "/reviews" ? "page" : pathname.startsWith("/reviews/") ? "location" : undefined}>Solicitudes</Link>
      <Link href="/blocks" aria-current={pathname === "/blocks" ? "page" : undefined}>Bloqueos</Link>
      <Link href="/activities" aria-current={pathname === "/activities" ? "page" : undefined}>Actividades</Link>
      <Link href="/laboratory-settings" aria-label="Configuración del laboratorio" aria-current={pathname === "/laboratory-settings" ? "page" : undefined}>
        <span className="admin-nav-full-label">Configuración del laboratorio</span>
        <span className="admin-nav-short-label" aria-hidden="true">Config.</span>
      </Link>
    </nav> : <nav className="catalog-nav" aria-label={groups ? "Navegación de docente o monitor" : "Navegación de estudiante"}>
      <Link href="/catalog" aria-current={pathname === "/catalog" || pathname.startsWith("/catalog/") ? "page" : undefined}>
        <span className="catalog-nav-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/catalog.svg" alt="" width="24" height="24" />
        </span>
        Catálogo
      </Link>
      <Link href={ownReservations} aria-current={pathname === ownReservations ? "page" : undefined}>
        <span className="catalog-nav-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/reservations.svg" alt="" width="24" height="24" />
        </span>
        {groups ? "Mis prácticas" : "Mis reservas"}
      </Link>
      <Link href="/notifications" aria-current={pathname === "/notifications" ? "page" : undefined}>Notificaciones</Link>
    </nav>
  );
}
