"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function CatalogHeader({ admin = false }: { admin?: boolean }) {
  const pathname = usePathname();
  const [contrast, setContrast] = useState(false);
  useEffect(() => {
    setContrast(localStorage.getItem("agendalab-high-contrast") === "true");
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-catalog-high-contrast", contrast);
    return () => document.documentElement.removeAttribute("data-catalog-high-contrast");
  }, [contrast]);

  function toggleContrast() {
    localStorage.setItem("agendalab-high-contrast", String(!contrast));
    setContrast(!contrast);
  }

  return (
    <>
      <a className="catalog-skip" href="#catalog-main">Saltar al contenido principal</a>
      <header className="catalog-header">
        <div className="crest">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/university-crest.png" alt="Universidad Nacional de Colombia" />
        </div>
        <Link href={admin ? "/reviews" : "/catalog"} className="catalog-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/calendar-brand.svg" alt="" width="32" height="32" />
          AgendaLab
        </Link>
        <span className="catalog-institution">Facultad de Ingeniería · Sede Bogotá</span>
        <button className="contrast-button" type="button" aria-pressed={contrast} onClick={toggleContrast}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/contrast.svg" alt="" width="22" height="22" />
          <span>Alto contraste</span>
        </button>
        <details className="catalog-accessibility">
          <summary className="contrast-button">
            <img src="/availability/accessibility.svg" alt="" width="22" height="22" />
            <span>Accesibilidad</span>
          </summary>
          <div className="catalog-card">
            <p>Use Tab para recorrer los controles y Enter para activarlos. Puede cambiar el contraste desde el encabezado.</p>
          </div>
        </details>
      </header>
      {admin ? <nav className="catalog-nav" aria-label="Navegación de administrador">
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
      </nav>}
    </>
  );
}
