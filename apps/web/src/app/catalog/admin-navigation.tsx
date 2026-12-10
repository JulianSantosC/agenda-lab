import Link from "next/link";
import { useState } from "react";

const destinations = [
  { href: "/agenda", label: "Agenda", icon: "M5 5h14v15H5zM8 3v4m8-4v4M5 9h14m-9 5h4" },
  { href: "/reviews", label: "Solicitudes", icon: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6" },
  { href: "/blocks", label: "Bloqueos", icon: "M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2" },
  { href: "/reports/occupancy", label: "Reportes", icon: "M5 20V11m7 9V4m7 16v-6" },
  { href: "/activities", label: "Actividades", icon: "M9 5h10M9 12h10M9 19h10M5 5h.01M5 12h.01M5 19h.01" },
  { href: "/laboratory-settings", label: "Configuración del laboratorio", short: "Config.",
    icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-2-5h4l.5 2.2 2 .9 2-.8 2 3.4-1.5 1.6v2.4l1.5 1.6-2 3.4-2-.8-2 .9-.5 2.2h-4l-.5-2.2-2-.9-2 .8-2-3.4 1.5-1.6v-2.4L3.5 8.7l2-3.4 2 .8 2-.9z" },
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

  return <nav className="catalog-nav" aria-label="Navegación de administrador">
    {laboratoryName && <div className="activity-admin-context">
      <span>Administrador del laboratorio</span>
      <strong>{laboratoryName}</strong>
    </div>}
    {destinations.map((destination) => <Link key={destination.href} href={destination.href}
      aria-label={destination.label}
      aria-current={pathname === destination.href ? "page" : pathname.startsWith(destination.href + "/") ? "location" : undefined}>
      <NavigationIcon path={destination.icon} />
      {"short" in destination ? <>
        <span className="admin-nav-full-label">{destination.label}</span>
        <span className="admin-nav-short-label" aria-hidden="true">{destination.short}</span>
      </> : destination.label}
    </Link>)}
    {laboratoryName && <Link className="activity-admin-help" href="/help">Ayuda y soporte</Link>}
    <button type="button" className="admin-nav-logout" aria-label="Cerrar sesión" disabled={busy} onClick={() => void logout()}>
      <NavigationIcon path="M10 4H5v16h5m4-13 5 5-5 5m-5-5h10" />
      <span className="admin-nav-full-label">{busy ? "Cerrando sesión…" : "Cerrar sesión"}</span>
      <span className="admin-nav-short-label" aria-hidden="true">Salir</span>
    </button>
    {error && <p className="admin-nav-error form-error" role="alert">No pudimos cerrar la sesión. Inténtelo de nuevo.</p>}
  </nav>;
}
