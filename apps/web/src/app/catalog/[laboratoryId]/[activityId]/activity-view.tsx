"use client";

import Link from "next/link";
import { type Activity, activityPath, formatActivityMinutes, trainingCatalogPath } from "../../catalog-api";
import { Breadcrumbs, CatalogIcon, QueryFeedback, Tricolor } from "../../catalog-parts";
import { useCatalogData } from "../../use-catalog-data";
import { WeekAvailability } from "./availability/week-availability";

export function ActivityView({ laboratoryId, activityId, today }: {
  laboratoryId: string;
  activityId: string;
  today?: string;
}) {
  const { data: activity, error, errorStatus, retry } = useCatalogData<Activity>(
    `laboratories/${encodeURIComponent(laboratoryId)}/activities/${encodeURIComponent(activityId)}`,
  );
  if (!activity) {
    return (
      <>
        <h1>{today ? "Franjas disponibles" : "Detalle de la actividad"}</h1>
        {errorStatus === 404 ? <div className="catalog-alert warning">
          <p role="alert">{error}</p>
          <Link className="catalog-button secondary" href="/catalog">Volver al catálogo</Link>
        </div> : <QueryFeedback error={error} retry={retry}>Cargando la actividad…</QueryFeedback>}
      </>
    );
  }
  if (today) return <WeekAvailability activity={activity} today={today} />;

  const notice = (minutes: number) => minutes === 0 ? "Hasta el inicio de la franja" : `Hasta ${formatActivityMinutes(minutes)} antes`;
  const rules = [
    { icon: "people", label: "Asistentes", value: `Mín. ${activity.minAttendees} · Máx. ${activity.maxAttendees} personas` },
    { icon: "clock", label: "Duración", value: formatActivityMinutes(activity.durationMinutes) },
    { icon: "flask", label: "Práctica guiada", value: activity.guided ? "Sí" : "No" },
    { icon: "approval", label: "Aprobación del administrador", value: activity.requiresAdminApproval || activity.isTraining ? "Requiere" : "No requiere" },
    { icon: "approval", label: "Aval de su docente o monitor", value: activity.requiresInstructorEndorsement ? "Requiere" : "No requiere" },
    { icon: "calendar", label: "Cancelar sin incumplimiento", value: notice(activity.cancellationNoticeMinutes) },
    { icon: "calendar", label: "Reprogramar sin incumplimiento", value: notice(activity.rescheduleNoticeMinutes) },
  ] as const;
  const providedEquipment = activity.providedEquipment?.split(/\r?\n/).map((item) => item.replace(/^\s*[•*-]\s+/, "").trim()).filter(Boolean);

  return (
    <>
      <Breadcrumbs activity={activity} />
      <h1>{activity.name}</h1>
      <p className="catalog-muted">{activity.description}</p>
      <Tricolor />
      {activity.requiresTraining && (
        <section className="catalog-alert warning training-callout" aria-labelledby="training-heading">
          <CatalogIcon name="warning" size={24} />
          <div>
            <h2 id="training-heading">Esta actividad requiere capacitación previa</h2>
            <p>Debe agendar la capacitación y tenerla aprobada antes del inicio de su práctica. Si ya la tiene acreditada, no necesita repetirla.</p>
            {!activity.bookingForGroup && <Link href={trainingCatalogPath(activity)}>Agendar capacitación</Link>}
          </div>
        </section>
      )}
      <div className="activity-detail">
        <div>
          <section className="catalog-card">
            <h2>Lo que proporciona el laboratorio</h2>
            {providedEquipment?.length ? <ul className="activity-equipment">
              {providedEquipment.map((item, index) => <li key={index}>{item}</li>)}
            </ul> : <p>El laboratorio aún no ha publicado esta información.</p>}
          </section>
          <section className="catalog-card">
            <h2>Lo que debe traer usted</h2>
            {activity.requiredEquipment && <p className="activity-equipment-text">{activity.requiredEquipment}</p>}
            {!activity.requiredEquipment && !activity.additionalNote && <p>El laboratorio aún no ha publicado esta información.</p>}
            {activity.additionalNote && <p>{activity.additionalNote}</p>}
          </section>
        </div>
        <aside className="catalog-card">
          <h2>Reglas de la actividad</h2>
          <dl className="activity-rules">
            {rules.map(({ icon, label, value }) => <div key={label}>
              <dt><CatalogIcon name={icon} />{label}</dt>
              <dd>{value}</dd>
            </div>)}
          </dl>
          <Link className="catalog-button" href={`${activityPath(activity)}/availability`}>
              {activity.bookingForGroup ? "Reservar para un grupo" : "Ver franjas disponibles"}
            </Link>
        </aside>
      </div>
    </>
  );
}
