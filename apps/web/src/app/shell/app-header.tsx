"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccessibility } from "./accessibility";

export function AppHeader() {
  const pathname = usePathname();
  const home = pathname === "/reviews" || pathname.startsWith("/reviews/") ? "/reviews" : pathname === "/agenda" || pathname === "/attendance" || pathname === "/laboratory-settings" || pathname === "/blocks" || pathname === "/schedules" || pathname === "/activities" || pathname.startsWith("/reports") ? "/agenda"
    : pathname === "/reservations" || pathname === "/practices" || pathname === "/notifications" || pathname === "/profile" || pathname.startsWith("/catalog")
      ? "/catalog"
      : "/";
  const { highContrast, toggleContrast, openPanel } = useAccessibility();

  return (
    <>
      <a className="catalog-skip" href="#main-content">Saltar al contenido principal</a>
      <header className="catalog-header">
        <div className="crest">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/university-crest.png" alt="Universidad Nacional de Colombia" />
        </div>
        <Link href={home} className="catalog-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/calendar-brand.svg" alt="" width="32" height="32" />
          AgendaLab
        </Link>
        <span className="catalog-institution">Facultad de Ingeniería · Sede Bogotá</span>
        <button className="contrast-button" type="button" aria-pressed={highContrast} onClick={toggleContrast}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/contrast.svg" alt="" width="22" height="22" />
          <span>Alto contraste</span>
        </button>
        <button className="contrast-button" type="button" aria-haspopup="dialog" aria-controls="accessibility-panel" onClick={openPanel}>
          <Image src="/availability/accessibility.svg" alt="" width={22} height={22} />
          <span>Accesibilidad</span>
        </button>
      </header>
    </>
  );
}
