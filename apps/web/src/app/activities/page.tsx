"use client";

import { useEffect, useRef, useState } from "react";
import { activitySummary, mutateCatalogData, type Activity } from "../catalog/catalog-api";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";

const restrictionFields = [
  ["minBookingNoticeMinutes", "Anticipación mínima en minutos", 0, 0],
  ["maxBookingNoticeMinutes", "Anticipación máxima en minutos", 10080, 0],
  ["cancellationNoticeMinutes", "Plazo de cancelación en minutos", 1440, 0],
  ["rescheduleNoticeMinutes", "Plazo de reprogramación en minutos", 720, 0],
  ["maxUsesPerSlot", "Límite de reservas por franja", 1, 1],
] as const;

type ManagedActivity = Omit<Activity, "laboratoryId" | "laboratoryName"> & {
  active: boolean; instructorId: string | null; revision: number; ruleVersion: string;
} & Record<(typeof restrictionFields)[number][0], number | null>;
type Management = { capacity: number; activities: ManagedActivity[]; instructors: { id: string; name: string }[] };
type Impact = {
  status: "confirmation_required";
  confirmation: string;
  affected: { id: string; reference: string | null; startsAt: string; attendees: number | null }[];
};

const requirements = [
  ["requiresTraining", "Requiere capacitación"],
  ["guided", "Práctica guiada"],
  ["requiresAdminApproval", "Requiere aprobación del administrador"],
  ["requiresInstructorEndorsement", "Requiere aval docente"],
] as const;

function ImpactDialog({ impact, busy, error, onClose, onConfirm }: {
  impact: Impact; busy: boolean; error: string; onClose: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    heading.current?.focus();
    return () => element?.close();
  }, []);

  return <dialog className="reservation-dialog" ref={dialog} aria-labelledby="activity-impact-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id="activity-impact-title" ref={heading} tabIndex={-1}>Este cambio afecta reservas futuras</h2>
    <p>Si guarda, las reservas de esta lista conservarán sus condiciones actuales.</p>
    <ul>{impact.affected.map(({ id, reference, startsAt, attendees }) => <li key={id}>
      {reference ?? `Reserva ${id}`} · {formatDateTime(startsAt)} · {attendees == null ? "Sin cantidad registrada" : `${attendees} asistentes`}
    </li>)}</ul>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="reservation-actions">
      <button className="catalog-button secondary" type="button" onClick={onClose} disabled={busy}>Volver a editar</button>
      <button className="catalog-button" type="button" onClick={onConfirm} disabled={busy}>{busy ? "Guardando…" : "Confirmar cambio"}</button>
    </div>
  </dialog>;
}

function ActivityForm({ path, management, activity, cancel, saved }: {
  path: string; management: Management; activity?: ManagedActivity; cancel: () => void; saved: () => void;
}) {
  const [endorsement, setEndorsement] = useState(activity?.requiresInstructorEndorsement ?? false);
  const [active, setActive] = useState(activity?.active ?? true);
  const [impact, setImpact] = useState<Impact>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  useEffect(() => { heading.current?.focus(); }, []);

  async function save(confirmation?: string) {
    if (pending.current || !form.current) return;
    const fields = new FormData(form.current);
    const restrictions = Object.fromEntries(restrictionFields.flatMap(([key]) => {
      const value = fields.get(key);
      return value === "" ? [] : [[key, Number(value)]];
    }));
    if (restrictions.minBookingNoticeMinutes > restrictions.maxBookingNoticeMinutes) {
      setError("La anticipación mínima no puede superar la anticipación máxima.");
      form.current.querySelector<HTMLInputElement>('[name="maxBookingNoticeMinutes"]')?.focus();
      return;
    }
    const payload = {
      ...restrictions,
      name: fields.get("name"), description: fields.get("description"), additionalNote: fields.get("additionalNote"),
      providedEquipment: fields.get("providedEquipment"), requiredEquipment: fields.get("requiredEquipment"),
      durationMinutes: Number(fields.get("durationMinutes")), minAttendees: Number(fields.get("minAttendees")),
      maxAttendees: Number(fields.get("maxAttendees")), active, instructorId: fields.get("instructorId"),
      ...Object.fromEntries(requirements.map(([key]) => [key, fields.get(key) === "yes"])),
      revision: activity?.revision, confirmation,
    };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await mutateCatalogData<Impact | { status: "saved" }>(activity ? `${path}/${activity.id}` : path, {
        method: activity ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (result.status === "confirmation_required") setImpact(result);
      else saved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos guardar la actividad. Inténtelo de nuevo.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <h2 ref={heading} tabIndex={-1}>{activity ? "Editar actividad" : "Nueva actividad"}</h2>
    <form ref={form} className="catalog-card reservation-card" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {error && !impact && <p className="form-error" role="alert">{error}</p>}
      <fieldset disabled={busy} className="activity-fields">
        <legend>Datos de la actividad</legend>
        <label>Nombre <input name="name" required defaultValue={activity?.name} /></label>
        <label>Descripción <textarea name="description" required rows={3} defaultValue={activity?.description ?? ""} /></label>
        <div className="activity-grid">
          <label>Duración en minutos <input name="durationMinutes" type="number" min={1} max={32767} required defaultValue={activity?.durationMinutes} /></label>
          <label>Mínimo de asistentes <input name="minAttendees" type="number" min={1} max={management.capacity} required defaultValue={activity?.minAttendees ?? 1} /></label>
          <label>Máximo de asistentes <input name="maxAttendees" type="number" min={1} max={management.capacity} required
            aria-describedby="activity-capacity" defaultValue={activity?.maxAttendees} /></label>
        </div>
        <p className="catalog-muted" id="activity-capacity">Aforo del laboratorio: {management.capacity} personas.</p>
      </fieldset>
      <fieldset disabled={busy} className="activity-fields">
        <legend>Elementos y requisitos</legend>
        <p className="catalog-muted" id="activity-equipment">Escriba un elemento por línea.</p>
        <div className="activity-grid">
          <label>Lo que proporciona el laboratorio <textarea rows={3} name="providedEquipment" aria-describedby="activity-equipment" defaultValue={activity?.providedEquipment ?? ""} /></label>
          <label>Lo que debe traer el estudiante <textarea rows={3} name="requiredEquipment" aria-describedby="activity-equipment" defaultValue={activity?.requiredEquipment ?? ""} /></label>
        </div>
        <div className="activity-grid">
          {requirements.map(([key, label]) => <label key={key}>{label}
            <select name={key} defaultValue={activity?.[key] ? "yes" : "no"}
              onChange={key === "requiresInstructorEndorsement" ? (event) => setEndorsement(event.target.value === "yes") : undefined}
              aria-describedby={key === "guided" ? "activity-guided-help" : undefined}>
              <option value="no">No</option><option value="yes">Sí</option>
            </select>
          </label>)}
        </div>
        <p className="catalog-muted" id="activity-guided-help">La práctica guiada se coordina fuera de AgendaLab.</p>
        {endorsement && <label>Docente o monitor que recibe el aval
          <select name="instructorId" required defaultValue={activity?.instructorId ?? ""}>
            <option value="">Seleccione una persona</option>
            {management.instructors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>}
        <label>Notas <textarea name="additionalNote" rows={3} defaultValue={activity?.additionalNote ?? ""} /></label>
        <label>Estado
          <select value={active ? "active" : "inactive"} onChange={(event) => setActive(event.target.value === "active")}>
            <option value="active">Activa</option><option value="inactive">Inactiva</option>
          </select>
        </label>
        {!active && <p>La actividad se ocultará del catálogo y dejará de recibir reservas nuevas. Las reservas existentes se conservan.</p>}
      </fieldset>
      <fieldset disabled={busy} className="activity-fields" aria-describedby={activity ? "activity-rules-notice" : undefined}>
        <legend>Reglas de reserva</legend>
        {activity && <p id="activity-rules-notice">
          Versión {activity.ruleVersion}. Los cambios se aplican a reservas nuevas. Las reservas ya hechas conservan sus condiciones.
        </p>}
        <div className="activity-grid">
          {restrictionFields.map(([key, label, initial, min]) => {
            const inherited = key === "maxUsesPerSlot" && activity?.maxUsesPerSlot === null;
            return <label key={key}>{label}
              <input name={key} type="number" min={min} max={min === 1 ? 32767 : 2147483647}
                required={!inherited} defaultValue={activity ? activity[key] ?? "" : initial}
                aria-describedby={inherited ? "activity-slot-limit-help" : undefined} />
            </label>;
          })}
        </div>
        {activity?.maxUsesPerSlot === null && <p id="activity-slot-limit-help">
          Deje el límite vacío para conservar el valor configurado en cada franja.
        </p>}
      </fieldset>
      <p role="status">{busy && !impact ? "Guardando la actividad…" : ""}</p>
      <div className="reservation-actions">
        <button type="button" className="catalog-button secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button ref={submit} type="submit" className="catalog-button" disabled={busy}>Guardar actividad</button>
      </div>
    </form>
    {impact && <ImpactDialog impact={impact} busy={busy} error={error}
      onClose={() => { setImpact(undefined); setError(""); requestAnimationFrame(() => submit.current?.focus()); }}
      onConfirm={() => void save(impact.confirmation)} />}
  </>;
}

function LaboratoryActivities({ path }: { path: string }) {
  const management = useCatalogData<Management>(path);
  const [editing, setEditing] = useState<ManagedActivity | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const listTitle = useRef<HTMLHeadingElement>(null);

  function backToList() {
    setEditing(null);
    requestAnimationFrame(() => listTitle.current?.focus());
  }

  return <>
    <p role="status">{notice}</p>
    {management.data ? editing ? <ActivityForm path={path} management={management.data}
      activity={editing === "new" ? undefined : editing}
      cancel={backToList} saved={() => { setNotice("Se guardó la actividad."); setEditing(null); management.retry(); document.getElementById("activity-page-title")?.focus(); }} />
      : <section aria-labelledby="activities-list">
        <div className="reservation-actions">
          <h2 id="activities-list" ref={listTitle} tabIndex={-1}>Lista de actividades</h2>
          <button className="catalog-button" type="button" onClick={() => { setNotice(""); setEditing("new"); }}>Nueva actividad</button>
        </div>
        {management.data.activities.length === 0 && <p>Este laboratorio todavía no tiene actividades.</p>}
        <div className="activity-grid">
          {management.data.activities.map((activity) => <article className="catalog-card reservation-card" key={activity.id}>
            <h3>{activity.name}</h3>
            <p>{activity.active ? "Activa" : "Inactiva"} · {activitySummary(activity)}</p>
            <p>{activity.description}</p>
            <button className="catalog-button secondary" type="button" aria-label={`Editar ${activity.name}`}
              onClick={() => { setNotice(""); setEditing(activity); }}>Editar</button>
          </article>)}
        </div>
      </section> : <QueryFeedback error={management.error} retry={management.retry}>Consultando las actividades…</QueryFeedback>}
  </>;
}

export default function ActivitiesPage() {
  const [selected, setSelected] = useState("");
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const laboratory = selected || labs.data?.[0]?.id;
  const path = laboratory && `laboratories/${laboratory}/activities`;
  return <>
    <h1 id="activity-page-title" tabIndex={-1}>Actividades del laboratorio</h1>
    <Tricolor />
    {labs.data ? <>
      {labs.data.length > 1 ? <div className="attendee-form"><label htmlFor="activities-laboratory">Laboratorio</label>
        <select id="activities-laboratory" value={laboratory} onChange={(event) => setSelected(event.target.value)}>
          {labs.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div> : <p className="catalog-muted">{labs.data[0]?.name}</p>}
      {path ? <LaboratoryActivities key={path} path={path} /> : <p>No tiene laboratorios asignados.</p>}
    </> : <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
  </>;
}
