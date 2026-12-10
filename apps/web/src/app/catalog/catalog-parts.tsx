import type { ReactNode } from "react";
import Link from "next/link";
import { type Activity, activityPath } from "./catalog-api";

export function Tricolor() {
  return <div className="tricolor" aria-hidden="true" />;
}

export function Breadcrumbs({ activity, availability = false, current = "Franjas" }: {
  activity: Activity; availability?: boolean; current?: string;
}) {
  return (
    <nav className="breadcrumbs" aria-label="Ruta de navegación">
      <Link href="/catalog">Catálogo</Link>
      <span aria-hidden="true">›</span>
      {availability ? (
        <>
          <Link href={activityPath(activity)}>{activity.name}</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{current}</span>
        </>
      ) : <span aria-current="page">{activity.name}</span>}
    </nav>
  );
}

export function QueryFeedback({ error, retry, children }: { error?: string; retry: () => void; children: ReactNode }) {
  if (!error) return <p role="status">{children}</p>;
  return (
    <div className="catalog-alert">
      <p role="alert">{error}</p>
      <button type="button" className="catalog-button secondary" onClick={retry}>Volver a consultar</button>
    </div>
  );
}

export function ActivityRequirements({ activity }: { activity: Activity }) {
  return (
    <ul className="requirement-badges" aria-label="Requisitos">
      {activity.requiresTraining && <li className="badge warning">Requiere capacitación previa</li>}
      {activity.requiresAdminApproval && <li className="badge">Aprueba el administrador</li>}
      {activity.requiresInstructorEndorsement && <li className="badge">Requiere aval de su docente o monitor</li>}
    </ul>
  );
}

export function TrainingBookingNotice({ bookable = false }: { bookable?: boolean }) {
  return <div className="catalog-alert warning" role="status">
    <strong>Esta actividad requiere capacitación previa.</strong>
    <p>{bookable ? "Elija una franja de práctica. En el siguiente paso podrá elegir una capacitación que termine antes. El laboratorio debe aprobarla."
      : "Antes de reservar, consulte con el laboratorio cómo realizar la capacitación o acreditar la que ya completó."}</p>
  </div>;
}

export function FollowUpBookingNotice() {
  return <div className="catalog-alert warning" role="status">
    <strong>Su reserva requiere aprobación por seguimiento.</strong>
    <p>Puede enviar la solicitud. Quedará pendiente hasta que el administrador del laboratorio la revise.</p>
  </div>;
}
