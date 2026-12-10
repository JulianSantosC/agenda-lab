import Link from "next/link";
import { useState } from "react";

const destinations = [
  { href: "/agenda", label: "Agenda", icon: "M5 5h14v15H5zM8 3v4m8-4v4M5 9h14m-9 5h4" },
  { href: "/attendance", label: "Ingreso y asistencia", short: "Ingreso", primary: true, icon: "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m5-8h3v3H8zm5 5h3v3h-3z" },
  { href: "/reviews", label: "Solicitudes", short: "Solicitudes", primary: true, icon: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6" },
  { href: "/notifications", label: "Notificaciones", icon: "M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9m-8 12a2 2 0 0 0 4 0" },
  { href: "/reports", label: "Reportes", icon: "M5 20V11m7 9V4m7 16v-6" },
  { href: "/activities", label: "Actividades", short: "Actividades", primary: true, icon: "M9 5h10M9 12h10M9 19h10M5 5h.01M5 12h.01M5 19h.01" },
  { href: "/laboratory-settings", label: "Configuración del laboratorio", short: "Laboratorio", primary: true,
    icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-2-5h4l.5 2.2 2 .9 2-.8 2 3.4-1.5 1.6v2.4l1.5 1.6-2 3.4-2-.8-2 .9-.5 2.2h-4l-.5-2.2-2-.9-2 .8-2-3.4 1.5-1.6v-2.4L3.5 8.7l2-3.4 2 .8 2-.9z" },
  { href: "/schedules", label: "Horarios", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2" },
] as const;

function NavigationIcon({ path }: { path: string }) {
  return <svg aria-hidden="true" className="admin-nav-icon" viewBox="0 0 24 24" width="20" height="20"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>;
}

export function AdminNavigation({ pathname, laboratoryName }: { pathname: string; laboratoryName?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      if (response.ok || response.status === 401) {
        window.location.replace("/");
        return;
      }
      setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function destinationLink(destination: (typeof destinations)[number], className?: string, close?: () => void, short = false) {
    const current = pathname === destination.href || (pathname === "/blocks" && destination.href === "/schedules") || pathname.startsWith(destination.href + "/");
    return <Link key={destination.href} href={destination.href} className={className} onClick={close}
      aria-label={destination.label} aria-current={current ? "page" : undefined}>
      <NavigationIcon path={destination.icon} />
      <span>{short && "short" in destination ? destination.short : destination.label}</span>
    </Link>;
  }

  const [more, setMore] = useState(false);
  const logoutButton = <button type="button" className="admin-nav-logout" disabled={busy} onClick={() => void logout()}>
    <NavigationIcon path="M10 4H5v16h5m4-13 5 5-5 5m-5-5h10" />
    {busy ? "Cerrando sesión…" : "Cerrar sesión"}
  </button>;

  return <nav className="catalog-nav" aria-label="Navegación de administrador">
    {laboratoryName && <div className="activity-admin-context">
      <span>Administrador del laboratorio</span>
      <strong>{laboratoryName}</strong>
    </div>}
    {destinations.map((destination) => destinationLink(destination, "admin-nav-desktop"))}
    {laboratoryName && <Link className="activity-admin-help admin-nav-desktop" href="/help">Ayuda y soporte</Link>}
    <div className="admin-nav-desktop">{logoutButton}{error && <p role="alert">No pudimos cerrar la sesión. Inténtelo de nuevo.</p>}</div>
    {destinations.filter(({ href }) => href === "/laboratory-settings" || href === "/activities").reverse()
      .map((destination) => destinationLink(destination, "admin-nav-mobile", () => setMore(false), true))}
    <div className="admin-nav-mobile admin-nav-more" onKeyDown={(event) => {
      if (event.key !== "Escape" || !more) return;
      event.currentTarget.querySelector("button")?.focus();
      setMore(false);
    }}>
      <button type="button" aria-expanded={more} aria-controls="admin-more" onClick={() => setMore(!more)}>
        <NavigationIcon path="M4 12h.01M12 12h.01M20 12h.01" />Más
      </button>
      <div id="admin-more" hidden={!more} className="catalog-card">
        {destinations.filter((destination) => !("primary" in destination)).map((destination) => destinationLink(destination, undefined, () => setMore(false)))}
        <Link href="/profile" aria-current={pathname === "/profile" ? "page" : undefined} onClick={() => setMore(false)}>Mi perfil</Link>
        <Link href="/help" onClick={() => setMore(false)}>Ayuda y soporte</Link>
        {logoutButton}
        {error && <p role="alert">No pudimos cerrar la sesión. Inténtelo de nuevo.</p>}
      </div>
    </div>
    {destinations.filter(({ href }) => href === "/reviews" || href === "/attendance").reverse()
      .map((destination) => destinationLink(destination, "admin-nav-mobile", () => setMore(false), true))}
  </nav>;
}
