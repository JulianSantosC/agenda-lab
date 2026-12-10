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

const iconPaths = {
  people: "M13 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-3-10a4 4 0 0 1 0 8M11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  flask: "M9 3h6m-5 0v7l-5 9a1 1 0 0 0 1 2h12a1 1 0 0 0 1-2l-5-9V3M8 16h8",
  training: "m2 10 10-5 10 5-10 5-10-5Zm4 2v5c3 3 9 3 12 0v-5",
  approval: "M7 3h10M7 21h10M8 3v4l4 5-4 5v4m8-18v4l-4 5 4 5v4",
  check: "m5 12 4 4L19 6",
  chevron: "m9 5 7 7-7 7",
  search: "m16 16 5 5m-3-10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  calendar: "M7 3v4m10-4v4M4 10h16M4 5h16v16H4z",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9m-8 12a2 2 0 0 0 4 0",
  warning: "M12 3 2 21h20L12 3Zm0 6v5m0 3v.1",
};

export function CatalogIcon({ name, size = 16 }: { name: keyof typeof iconPaths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>;
}

export function ActivityRequirements({ activity }: { activity: Activity }) {
  return (
    <ul className="requirement-badges" aria-label="Requisitos">
      {activity.requiresTraining && <li className="badge warning"><CatalogIcon name="training" />Requiere capacitación previa</li>}
      {(activity.requiresAdminApproval || activity.isTraining) && <li className="badge"><CatalogIcon name="approval" />Aprueba el administrador</li>}
      {activity.requiresInstructorEndorsement && <li className="badge"><CatalogIcon name="approval" />Requiere aval de su docente o monitor</li>}
      {!activity.requiresTraining && !activity.requiresAdminApproval && !activity.isTraining && !activity.requiresInstructorEndorsement &&
        <li className="badge immediate"><CatalogIcon name="check" />Confirmación inmediata</li>}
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
