"use client";

import Link from "next/link";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";
import { useAccessibility } from "../shell/accessibility";
import { accountRoleLabels, type AccountProfile } from "./account-profile";
import { SignOutDialog } from "./sign-out-dialog";

export default function ProfilePage() {
  const { data, error, errorStatus, retry } = useCatalogData<AccountProfile>("auth/me");
  const { openPanel } = useAccessibility();

  return (
    <>
      <h1>Mi perfil</h1>
      <p className="catalog-muted">Datos tomados de su cuenta institucional. AgendaLab no guarda contraseñas.</p>
      <Tricolor />
      {data ? (
        <dl className="catalog-card profile-data">
          <div><dt>Nombre</dt><dd>{data.fullName}</dd></div>
          <div className="profile-email"><dt>Correo institucional</dt><dd>{data.email}</dd></div>
          <div><dt>Rol</dt><dd>{data.role ? accountRoleLabels[data.role] : "Sin rol asignado"}</dd></div>
        </dl>
      ) : errorStatus === 401 ? (
        <div className="catalog-alert">
          <p role="alert">Su sesión terminó. Ingrese de nuevo con su cuenta institucional.</p>
          <Link className="catalog-button secondary" href="/">Ir al inicio</Link>
        </div>
      ) : <QueryFeedback error={error} retry={retry}>Cargando su perfil…</QueryFeedback>}
      <div className="profile-actions">
        <button type="button" className="catalog-button secondary" aria-haspopup="dialog"
          aria-controls="accessibility-panel" onClick={openPanel}>Preferencias de accesibilidad</button>
        {errorStatus !== 401 && <SignOutDialog />}
      </div>
    </>
  );
}
