"use client";

import { useState } from "react";
import Link from "next/link";
import { type Activity, activityPath, mutateCatalogData } from "./catalog-api";
import { ActivityRequirements, CatalogIcon, QueryFeedback, Tricolor } from "./catalog-parts";
import { useCatalogData } from "./use-catalog-data";

export function CatalogView({ laboratoryId, trainingFor }: { laboratoryId?: string; trainingFor?: string }) {
  const filtered = typeof trainingFor === "string" && typeof laboratoryId === "string";
  const query = filtered ? `?${new URLSearchParams({ laboratoryId, trainingFor })}` : "";
  const { data, error, retry } = useCatalogData<Activity[]>(`catalog/activities${query}`);
  const [draft, setDraft] = useState("");
  const [subscription, setSubscription] = useState<"idle" | "sending" | "subscribed" | "error">("idle");
  const search = draft.trim();
  const normalize = (value: string) => value.toLocaleLowerCase("es-CO").normalize("NFD").replace(/\p{M}/gu, "");
  const matches = data?.filter((activity) => normalize(activity.name).includes(normalize(search)));
  const laboratoryNames = new Set(data?.map((activity) => activity.laboratoryName));

  async function subscribe() {
    if (!filtered) return;
    setSubscription("sending");
    try {
      const { status } = await mutateCatalogData<{ status: "subscribed" | "published" }>(
        `laboratories/${encodeURIComponent(laboratoryId)}/activities/${encodeURIComponent(trainingFor)}/training-subscription`,
        { method: "POST" },
      );
      setSubscription(status === "subscribed" ? "subscribed" : "idle");
      if (status === "published") retry();
    } catch {
      setSubscription("error");
    }
  }

  return (
    <>
      {filtered && <Link href={`/catalog/${encodeURIComponent(laboratoryId)}/${encodeURIComponent(trainingFor)}`}>Volver a la actividad</Link>}
      <h1>{filtered ? "Capacitaciones de la actividad" : "Catálogo de actividades"}</h1>
      <p className="catalog-muted">{filtered ? "La solicitud de capacitación requiere aprobación del administrador del laboratorio."
        : "Elija la actividad que necesita. Revise sus requisitos antes de reservar."}</p>
      <Tricolor />
      {!matches ? <QueryFeedback error={error} retry={retry}>Cargando actividades…</QueryFeedback> : (
        <>
          {(!filtered || Boolean(data?.length)) && <form className="catalog-search" role="search" onSubmit={(event) => {
            event.preventDefault();
            document.getElementById("catalog-results")?.focus();
          }}>
            <label htmlFor="catalog-search">Buscar {filtered ? "capacitación" : "actividad"} por nombre</label>
            <input id="catalog-search" placeholder={filtered ? undefined : "Ej.: impresión 3D"} value={draft}
              onChange={(event) => setDraft(event.target.value)} />
            <button className="catalog-button" type="submit">Buscar</button>
          </form>}
          {matches.length ? <>
            <p id="catalog-results" className="catalog-muted catalog-count" role="status" tabIndex={-1}>
              {matches.length === 1 ? "1 actividad disponible" : `${matches.length} actividades disponibles`}
              {laboratoryNames.size === 1 && ` en el ${data?.[0]?.laboratoryName}`}
            </p>
            <div className="catalog-grid">
              {matches.map((activity) => (
                <article className="catalog-card activity-card" key={`${activity.laboratoryId}/${activity.id}`}>
                  <h2>{activity.name}</h2>
                  <p className="catalog-muted">{activity.description}</p>
                  {laboratoryNames.size > 1 && <p className="catalog-muted">{activity.laboratoryName}</p>}
                  <ul className="activity-metadata catalog-muted">
                    <li><CatalogIcon name="people" />{activity.minAttendees === activity.maxAttendees ? activity.minAttendees : `${activity.minAttendees}–${activity.maxAttendees}`} personas</li>
                    <li><CatalogIcon name="clock" />{activity.durationMinutes % 60 ? `${activity.durationMinutes} min` : `${activity.durationMinutes / 60} h`}</li>
                    <li><CatalogIcon name="flask" />{activity.guided ? "Guiada" : "Autónoma"}</li>
                  </ul>
                  <ActivityRequirements activity={activity} />
                  <Link className="catalog-card-link" href={activityPath(activity)}
                    aria-label={activity.bookingForGroup ? `Reservar ${activity.name} para un grupo` : `Ver requisitos y franjas de ${activity.name}`}>
                    {activity.bookingForGroup ? "Reservar para un grupo" : "Ver requisitos y franjas"} <CatalogIcon name="chevron" />
                  </Link>
                </article>
              ))}
            </div>
          </> : (
            <section id="catalog-results" className="catalog-card empty-week catalog-empty" aria-labelledby="catalog-empty-heading" tabIndex={-1}>
              <div className="empty-icon"><CatalogIcon name={filtered && !search ? "training" : "search"} size={32} /></div>
              <div role="status"><h2 id="catalog-empty-heading">{search ? `No encontramos “${search}”` : filtered ? "Aún no hay una capacitación publicada" : "No hay actividades disponibles"}</h2></div>
              {search ? <>
                <p className="catalog-muted">No hay actividades activas con ese nombre. Revise la ortografía o explore el catálogo completo.</p>
                <button className="catalog-button secondary" type="button" onClick={() => {
                  setDraft("");
                  document.getElementById("catalog-search")?.focus();
                }}>Ver todas las {filtered ? "capacitaciones" : "actividades"}</button>
              </> : filtered ? <>
                <p>El administrador del laboratorio creará la capacitación. Pida que le avisemos cuando esté publicada para que pueda solicitarla.</p>
                <button type="button" className="catalog-button secondary" disabled={subscription === "sending" || subscription === "subscribed"}
                  onClick={subscribe}>Avisarme cuando esté disponible</button>
                {subscription === "subscribed" && <p role="status">Recibirá un aviso en Notificaciones cuando el administrador publique la capacitación.</p>}
                {subscription === "error" && <p role="alert">No pudimos registrar el aviso. Inténtelo de nuevo.</p>}
              </> : <p className="catalog-muted">El laboratorio aún no tiene actividades activas en el catálogo.</p>}
            </section>
          )}
        </>
      )}
    </>
  );
}
