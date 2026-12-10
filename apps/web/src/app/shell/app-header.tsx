"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AppHeader() {
  const pathname = usePathname();
  const home = pathname === "/reviews" || pathname.startsWith("/reviews/") ? "/reviews" : pathname === "/agenda" || pathname === "/attendance" || pathname === "/laboratory-settings" || pathname === "/blocks" || pathname === "/schedules" || pathname === "/activities" || pathname.startsWith("/reports") ? "/agenda"
    : pathname === "/reservations" || pathname === "/practices" || pathname === "/notifications" || pathname.startsWith("/catalog")
      ? "/catalog"
      : "/";
  const [contrast, setContrast] = useState(false);
  useEffect(() => {
    setContrast(localStorage.getItem("agendalab-high-contrast") === "true");
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-high-contrast", contrast);
    return () => document.documentElement.removeAttribute("data-high-contrast");
  }, [contrast]);

  function toggleContrast() {
    localStorage.setItem("agendalab-high-contrast", String(!contrast));
    setContrast(!contrast);
  }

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
            <button className="catalog-button secondary" type="button" aria-pressed={contrast} onClick={toggleContrast}>Alto contraste</button>
            <p>Use Tab para recorrer los controles y Enter para activarlos.</p>
          </div>
        </details>
      </header>
    </>
  );
}
