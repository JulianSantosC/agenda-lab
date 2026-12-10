"use client";

import { useState } from "react";
import Link from "next/link";
import { type Activity, activityPath, activitySummary } from "./catalog-api";
import { ActivityRequirements, QueryFeedback, Tricolor } from "./catalog-parts";
import { useCatalogData } from "./use-catalog-data";

export default function CatalogPage() {
  const { data, error, retry } = useCatalogData<Activity[]>("catalog/activities");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const matches = data?.filter((activity) => activity.name.toLocaleLowerCase("es-CO").includes(search));

  return (
    <>
      <h1>Catálogo de actividades</h1>
      <p className="catalog-muted">Elija la actividad que necesita. Revise sus requisitos antes de reservar.</p>
      <Tricolor />
      {!matches ? <QueryFeedback error={error} retry={retry}>Cargando actividades…</QueryFeedback> : (
        <>
          <form className="catalog-search" onSubmit={(event) => {
            event.preventDefault();
            setSearch(draft.trim().toLocaleLowerCase("es-CO"));
          }}>
            <label htmlFor="catalog-search">Buscar actividad por nombre</label>
            <input id="catalog-search" value={draft} onChange={(event) => setDraft(event.target.value)} />
            <button className="catalog-button" type="submit">Buscar</button>
          </form>
          <p className="catalog-muted" role="status">
            {matches.length === 1 ? "1 actividad disponible" : `${matches.length} actividades disponibles`}
          </p>
          <div className="catalog-grid">
            {matches.map((activity) => (
              <article className="catalog-card" key={`${activity.laboratoryId}/${activity.id}`}>
                <h2>{activity.name}</h2>
                <p>{activity.description}</p>
                <p className="catalog-muted">{activity.laboratoryName} · {activitySummary(activity)}</p>
                <ActivityRequirements activity={activity} />
                <Link className="catalog-card-link" href={activityPath(activity)}
                  aria-label={activity.bookingForGroup ? `Reservar ${activity.name} para un grupo` : `Ver requisitos y franjas de ${activity.name}`}>
                  {activity.bookingForGroup ? "Reservar para un grupo" : "Ver requisitos y franjas"} <span aria-hidden="true">›</span>
                </Link>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
