"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CatalogIcon } from "./catalog-parts";
import { AdminNavigation } from "./admin-navigation";
import { useCatalogData } from "./use-catalog-data";

export function CatalogNav({ admin = false, instructor = false, laboratoryName }: { admin?: boolean; instructor?: boolean; laboratoryName?: string }) {
  const pathname = usePathname();
  const { data: profile } = useCatalogData<{ role?: string; fullName?: string }>(admin || instructor ? null : "auth/me");
  const groups = instructor || profile?.role === "instructor";
  const ownReservations = groups ? "/practices" : "/reservations";
  const initials = profile?.fullName?.trim().split(/\s+/).slice(0, 2).map((name) => name.charAt(0)).join("").toLocaleUpperCase("es-CO");
  return (
    admin ? <AdminNavigation pathname={pathname} laboratoryName={laboratoryName} /> : <nav className="catalog-nav" aria-label={groups ? "Navegación de docente o monitor" : "Navegación de estudiante"}>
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
      {groups && <Link href="/reviews" aria-current={pathname === "/reviews" ? "page" : undefined}>
        <span className="catalog-nav-icon"><CatalogIcon name="approval" size={24} /></span>Avales
      </Link>}
      <Link href="/notifications" aria-current={pathname === "/notifications" ? "page" : undefined}>
        <span className="catalog-nav-icon"><CatalogIcon name="bell" size={24} /></span>
        <span className="catalog-nav-full-label">Notificaciones</span>
        <span className="catalog-nav-short-label">Avisos</span>
      </Link>
      {profile?.fullName && <div className="catalog-nav-profile">
        <span aria-hidden="true">{initials}</span>
        <div><strong>{profile.fullName}</strong><small>{groups ? "Docente o monitor" : "Estudiante"}</small></div>
      </div>}
    </nav>
  );
}
