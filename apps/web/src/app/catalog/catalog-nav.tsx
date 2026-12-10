"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CatalogIcon } from "./catalog-parts";
import { AdminNavigation } from "./admin-navigation";
import type { AccountProfile } from "../profile/account-profile";
import { AccountLink } from "./account-link";

export function CatalogNav({ admin = false, instructor = false, laboratoryName, profile }: { admin?: boolean; instructor?: boolean; laboratoryName?: string; profile?: AccountProfile }) {
  const pathname = usePathname();
  const groups = instructor || profile?.role === "instructor";
  const ownReservations = groups ? "/practices" : "/reservations";
  const reservationsLabel = groups ? "Mis prácticas" : "Mis reservas";
  return (
    admin ? <AdminNavigation pathname={pathname} laboratoryName={laboratoryName} /> : <nav className="catalog-nav" aria-label={groups ? "Navegación de docente o monitor" : "Navegación de estudiante"}>
      <Link href="/catalog" aria-current={pathname === "/catalog" || pathname.startsWith("/catalog/") ? "page" : undefined}>
        <span className="catalog-nav-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/catalog.svg" alt="" width="24" height="24" />
        </span>
        Catálogo
      </Link>
      <Link href={ownReservations} aria-label={reservationsLabel} aria-current={pathname === ownReservations ? "page" : undefined}>
        <span className="catalog-nav-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/reservations.svg" alt="" width="24" height="24" />
        </span>
        <span className="catalog-nav-full-label">{reservationsLabel}</span>
        <span className="catalog-nav-short-label">{groups ? "Prácticas" : "Reservas"}</span>
      </Link>
      {groups && <Link href="/reviews" aria-current={pathname === "/reviews" ? "page" : undefined}>
        <span className="catalog-nav-icon"><CatalogIcon name="approval" size={24} /></span>Avales
      </Link>}
      <Link href="/notifications" aria-current={pathname === "/notifications" ? "page" : undefined}>
        <span className="catalog-nav-icon"><CatalogIcon name="bell" size={24} /></span>
        <span className="catalog-nav-full-label">Notificaciones</span>
        <span className="catalog-nav-short-label">Avisos</span>
      </Link>
      <AccountLink profile={profile} current={pathname === "/profile"} />
    </nav>
  );
}
