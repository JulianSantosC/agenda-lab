"use client";

import Link from "next/link";
import { type Activity, activityPath, activitySummary } from "../../catalog-api";
import { ActivityRequirements, Breadcrumbs, QueryFeedback, TrainingBookingNotice, Tricolor } from "../../catalog-parts";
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
  const trainingRequired = activity.requiresTraining && !activity.bookingForGroup;
  if (today) return <WeekAvailability activity={activity} today={today} />;

  return (
    <>
      <Breadcrumbs activity={activity} />
      <h1>{activity.name}</h1>
      <p className="catalog-muted">{activity.description}</p>
      <Tricolor />
      {trainingRequired ? <TrainingBookingNotice /> : activity.requiresTraining && (
        <div className="catalog-alert warning">
          <strong>Esta actividad requiere capacitación previa.</strong>
          <p>Debe tenerla aprobada antes del inicio de la práctica.</p>
        </div>
      )}
      <div className="activity-detail">
        <div>
          <section className="catalog-card">
            <h2>Lo que proporciona el laboratorio</h2>
            <p>{activity.providedEquipment || "El laboratorio aún no ha publicado esta información."}</p>
          </section>
          <section className="catalog-card">
            <h2>Lo que debe traer usted</h2>
            <p>{activity.requiredEquipment || "El laboratorio aún no ha publicado esta información."}</p>
            {activity.additionalNote && <p>{activity.additionalNote}</p>}
          </section>
        </div>
        <aside className="catalog-card">
          <h2>Reglas de la actividad</h2>
          <p>{activitySummary(activity)}</p>
          <p>{activity.guided ? "Práctica guiada" : "Práctica autónoma"}</p>
          <ActivityRequirements activity={activity} />
          {trainingRequired ? <Link className="catalog-button secondary" href="/catalog">Ver otras actividades</Link> :
            <Link className="catalog-button" href={`${activityPath(activity)}/availability`}>
              {activity.bookingForGroup ? "Reservar para un grupo" : "Ver franjas disponibles"}
            </Link>}
        </aside>
      </div>
    </>
  );
}
