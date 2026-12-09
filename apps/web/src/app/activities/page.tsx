"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { mutateCatalogData, type Activity } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { StudentShell } from "../catalog/student-shell";
import { useCatalogData } from "../catalog/use-catalog-data";
import { EquipmentList } from "./equipment-list";

const minutesPerHour = 60;

const timeRestrictions = [
  ["minBookingNoticeMinutes", "Anticipación mínima (horas)", 0, "Por defecto 0. Tiempo mínimo antes del inicio de la franja."],
  ["maxBookingNoticeMinutes", "Anticipación máxima (horas)", 168, "Por defecto 168 horas, equivalentes a siete días."],
  ["cancellationNoticeMinutes", "Plazo de cancelación (horas)", 24, "Después de este plazo la cancelación cuenta como tardía."],
  ["rescheduleNoticeMinutes", "Plazo de reprogramación (horas)", 12, "Por defecto 12 horas antes del inicio."],
] as const;

type TimeRestriction = (typeof timeRestrictions)[number][0];

function displayHours(minutes: number | null | undefined) {
  return minutes == null ? "" : Number((minutes / minutesPerHour).toFixed(4));
}

type ManagedActivity = Omit<Activity, "laboratoryId" | "laboratoryName"> & {
  active: boolean; instructorId: string | null; revision: number; ruleVersion: string;
} & Record<TimeRestriction | "maxUsesPerSlot", number | null>;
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

function YesNo({ name, label, initial, onChange }: {
  name: string; label: string; initial?: boolean; onChange?: (value: boolean) => void;
}) {
  return <fieldset className="activity-choice">
    <legend>{label}</legend>
    <div className="activity-choice-options">
      {["yes", "no"].map((value) => <label key={value}>
        <input type="radio" name={name} value={value} defaultChecked={(value === "yes") === !!initial}
          onChange={() => onChange?.(value === "yes")} />
        <span>{value === "yes" ? "Sí" : "No"}</span>
      </label>)}
    </div>
  </fieldset>;
}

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
    const readMinutes = (name: string, label: string, min: number, max: number) => {
      const hours = Number(fields.get(name));
      const minutes = Math.round(hours * minutesPerHour);
      if (Number.isFinite(hours) && hours >= 0 && minutes >= min && minutes <= max) return minutes;
      setError(`Ingrese un valor válido para ${label.toLocaleLowerCase("es-CO")}.`);
      form.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus();
      return undefined;
    };
    const durationMinutes = readMinutes("durationMinutes", "Duración en horas", 1, 32767);
    if (durationMinutes === undefined) return;
    const restrictions: Partial<Record<TimeRestriction, number>> = {};
    for (const [key, label] of timeRestrictions) {
      const minutes = readMinutes(key, label, 0, 2147483647);
      if (minutes === undefined) return;
      restrictions[key] = minutes;
    }
    const maxUsesPerSlot = fields.get("maxUsesPerSlot");
    if ((restrictions.minBookingNoticeMinutes ?? 0) > (restrictions.maxBookingNoticeMinutes ?? 0)) {
      setError("La anticipación mínima no puede superar la anticipación máxima.");
      form.current.querySelector<HTMLInputElement>('[name="maxBookingNoticeMinutes"]')?.focus();
      return;
    }
    const payload = {
      ...restrictions, maxUsesPerSlot: maxUsesPerSlot === "" ? undefined : Number(maxUsesPerSlot),
      name: fields.get("name"), description: fields.get("description"), additionalNote: fields.get("additionalNote"),
      providedEquipment: fields.get("providedEquipment"), requiredEquipment: fields.get("requiredEquipment"),
      durationMinutes, minAttendees: Number(fields.get("minAttendees")),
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
    <header className="activity-form-header">
      <nav aria-label="Ruta de navegación">
        Administración <span aria-hidden="true">›</span>{" "}
        <button type="button" onClick={cancel} disabled={busy}>Actividades</button>{" "}
        <span aria-hidden="true">›</span>{" "}
        <span aria-current="page">{activity ? "Editar actividad" : "Nueva actividad"}</span>
      </nav>
      <h1 ref={heading} tabIndex={-1}>{activity ? "Editar actividad" : "Nueva actividad"}</h1>
      <p className="catalog-muted">Los campos con * son obligatorios.</p>
    </header>
    <form ref={form} className="activity-form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {error && !impact && <p className="form-error" role="alert">{error}</p>}
      <fieldset disabled={busy} className="catalog-card activity-fields" aria-labelledby="activity-details">
        <h2 id="activity-details">Información básica</h2>
        <label>Nombre de la actividad <span aria-hidden="true">*</span>
          <input name="name" required defaultValue={activity?.name} />
        </label>
        <label>Descripción <span aria-hidden="true">*</span>
          <textarea name="description" required rows={3} defaultValue={activity?.description ?? ""} />
        </label>
        <div className="activity-grid">
          <label>Duración (horas) <span aria-hidden="true">*</span>
            <input name="durationMinutes" type="number" min={0} step="any" required defaultValue={displayHours(activity?.durationMinutes)}
              aria-describedby="activity-duration-help" />
            <span className="catalog-muted" id="activity-duration-help">Determina la duración de cada franja en Horarios. Puede ingresar horas decimales.</span>
          </label>
          <label>Mínimo de participantes <span aria-hidden="true">*</span>
            <input name="minAttendees" type="number" min={1} max={management.capacity} required defaultValue={activity?.minAttendees ?? 1}
              aria-describedby="activity-min-help" />
            <span className="catalog-muted" id="activity-min-help">Debe ser 1 o más.</span>
          </label>
          <label>Máximo de participantes <span aria-hidden="true">*</span>
            <input name="maxAttendees" type="number" min={1} max={management.capacity} required defaultValue={activity?.maxAttendees}
              aria-describedby="activity-capacity" />
            <span className="catalog-muted" id="activity-capacity">No puede superar la capacidad del laboratorio ({management.capacity}).</span>
          </label>
        </div>
      </fieldset>
      <fieldset disabled={busy} className="catalog-card activity-fields" aria-labelledby="activity-requirements">
        <h2 id="activity-requirements">Requisitos</h2>
        <p className="catalog-muted">Se guardan como Sí/No y se muestran al estudiante antes de reservar.</p>
        <div className="activity-requirements">
          <YesNo name="guided" label="¿Es práctica guiada?" initial={activity?.guided} />
          <YesNo name="requiresTraining" label="¿Requiere capacitación previa?" initial={activity?.requiresTraining} />
          <YesNo name="requiresInstructorEndorsement" label="¿Requiere aval docente?" initial={activity?.requiresInstructorEndorsement}
            onChange={setEndorsement} />
          <YesNo name="requiresAdminApproval" label="¿Requiere aprobación del administrador?" initial={activity?.requiresAdminApproval} />
        </div>
        {endorsement && <label>Docente o monitor que revisa el aval <span aria-hidden="true">*</span>
          <select name="instructorId" required defaultValue={activity?.instructorId ?? ""} aria-describedby="activity-instructor-help">
            <option value="">Seleccione una persona</option>
            {management.instructors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <span id="activity-instructor-help" className="catalog-muted">Recibe la solicitud de aval de cada reserva (HU-51).</span>
        </label>}
      </fieldset>
      <fieldset disabled={busy} className="catalog-card activity-fields" aria-labelledby="activity-rules">
        <h2 id="activity-rules">Reglas y plazos</h2>
        <p className="catalog-muted" id="activity-hours-help">
          Se aplican solo a las reservas nuevas. La aprobación del administrador se define en «Requisitos».
          {" "}Los valores en horas se redondean al minuto más cercano.
          {activity && ` Versión ${activity.ruleVersion}.`}
        </p>
        <div className="activity-grid">
          {timeRestrictions.map(([key, label, initial, help]) => <Fragment key={key}>
            {key === "cancellationNoticeMinutes" && <label>Veces por franja {activity?.maxUsesPerSlot !== null && <span aria-hidden="true">*</span>}
              <input name="maxUsesPerSlot" type="number" min={1} max={32767} required={activity?.maxUsesPerSlot !== null}
                defaultValue={activity ? activity.maxUsesPerSlot ?? "" : 1} aria-describedby="activity-max-uses-help" />
              <span className="catalog-muted" id="activity-max-uses-help">{activity?.maxUsesPerSlot === null
                ? "Deje el campo vacío para usar el límite configurado en cada franja."
                : "Número máximo de reservas de esta actividad en la misma franja. Al menos 1."}</span>
            </label>}
            <label>
              {label} <span aria-hidden="true">*</span>
              <input name={key} type="number" min={0} step="any" required
                defaultValue={activity ? displayHours(activity[key]) : initial}
                aria-describedby={`activity-${key}-help activity-hours-help`} />
              <span className="catalog-muted" id={`activity-${key}-help`}>{help}</span>
            </label>
          </Fragment>)}
        </div>
      </fieldset>
      <EquipmentList title="Lo que proporciona el laboratorio" name="providedEquipment" initial={activity?.providedEquipment} disabled={busy}
        description="Equipos, herramientas y materiales que entrega el laboratorio. Es informativo." />
      <EquipmentList title="Lo que debe traer el estudiante" name="requiredEquipment" initial={activity?.requiredEquipment} disabled={busy}
        description="Elementos personales que el estudiante debe llevar. Se muestran en la ficha de la actividad antes de reservar." />
      <fieldset disabled={busy} className="catalog-card activity-fields" aria-labelledby="activity-publication">
        <h2 id="activity-publication">Notas y estado</h2>
        <label>Notas adicionales
          <textarea name="additionalNote" rows={3} defaultValue={activity?.additionalNote ?? ""} />
        </label>
        <label className="activity-state-field">Estado
          <select value={active ? "active" : "inactive"} aria-describedby="activity-state-help"
            onChange={(event) => setActive(event.target.value === "active")}>
            <option value="active">Activa</option><option value="inactive">Inactiva</option>
          </select>
          <span id="activity-state-help" className="catalog-muted">Las actividades inactivas no aparecen en el catálogo ni admiten reservas nuevas.</span>
        </label>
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

function ActivityListHeading({ headingRef }: { headingRef?: Ref<HTMLHeadingElement> }) {
  return <header className="activity-list-heading">
    <p className="catalog-muted">Administración <span aria-hidden="true">›</span> Actividades</p>
    <h1 ref={headingRef} id="activity-page-title" tabIndex={-1}>Actividades del laboratorio</h1>
    <p className="catalog-muted">Lo que los estudiantes pueden reservar. Solo las actividades activas aparecen en el catálogo.</p>
  </header>;
}

function formatListDuration(minutes: number) {
  const hours = Math.floor(minutes / minutesPerHour);
  const remainder = minutes % minutesPerHour;
  if (!hours) return `${remainder} min`;
  return remainder ? `${hours} h ${remainder} min` : `${hours} h`;
}

function LaboratoryActivities({ path, laboratoryPicker }: { path: string; laboratoryPicker: ReactNode }) {
  const management = useCatalogData<Management>(path);
  const [editing, setEditing] = useState<ManagedActivity | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const listTitle = useRef<HTMLHeadingElement>(null);
  const activities = management.data?.activities.filter((activity) =>
    (status === "all" || activity.active === (status === "active"))
    && activity.name.toLocaleLowerCase("es-CO").includes(search.trim().toLocaleLowerCase("es-CO"))) ?? [];
  const activeCount = activities.filter(({ active }) => active).length;

  function backToList() {
    setEditing(null);
    requestAnimationFrame(() => listTitle.current?.focus());
  }

  return <>
    <p role="status" className="activity-notice">{notice}</p>
    {!editing && <>
      <ActivityListHeading headingRef={listTitle} />
      {laboratoryPicker}
    </>}
    {management.data ? editing ? <ActivityForm path={path} management={management.data}
      activity={editing === "new" ? undefined : editing}
      cancel={backToList} saved={() => { setNotice("Se guardó la actividad."); setEditing(null); management.retry(); requestAnimationFrame(() => document.getElementById("activity-page-title")?.focus()); }} />
      : <section className="activity-list" aria-labelledby="activity-page-title">
        <div className="activity-list-header">
          <p className="catalog-muted" role="status">
            {activities.length} {activities.length === 1 ? "actividad" : "actividades"} · {activeCount} {activeCount === 1 ? "activa" : "activas"}
          </p>
          <button className="catalog-button" type="button" onClick={() => { setNotice(""); setEditing("new"); }}>+ Nueva actividad</button>
        </div>
        <div className="activity-filters">
          <label>Buscar actividad
            <input type="search" value={search} placeholder="Nombre de la actividad" onChange={(event) => setSearch(event.target.value)} />
          </label>
          <label>Estado
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">Todas</option>
              <option value="active">Activas</option>
              <option value="inactive">Inactivas</option>
            </select>
          </label>
        </div>
        {activities.length === 0 ? <p className="catalog-card" role="status">{management.data.activities.length
          ? "No encontramos actividades con esos filtros." : "Este laboratorio todavía no tiene actividades."}</p>
          : <div className="activity-table-panel">
            <table className="activity-table" aria-label="Lista de actividades">
              <thead>
                <tr>
                  <th scope="col">Actividad</th>
                  <th scope="col">Duración</th>
                  <th scope="col">Participantes</th>
                  <th scope="col">Estado</th>
                  <th scope="col" aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {activities.map((activity) => <tr key={activity.id}>
                  <th scope="row">{activity.name}</th>
                  <td>{formatListDuration(activity.durationMinutes)}</td>
                  <td>{activity.minAttendees === activity.maxAttendees
                    ? activity.minAttendees : `${activity.minAttendees} – ${activity.maxAttendees}`}</td>
                  <td><span className="activity-status" data-active={activity.active}>{activity.active ? "Activa" : "Inactiva"}</span></td>
                  <td><button className="activity-edit" type="button" aria-label={`Editar ${activity.name}`}
                    onClick={() => { setNotice(""); setEditing(activity); }}>Editar</button></td>
                </tr>)}
              </tbody>
            </table>
          </div>}
      </section> : <QueryFeedback error={management.error} retry={management.retry}>Consultando las actividades…</QueryFeedback>}
  </>;
}

export default function ActivitiesPage() {
  const [selected, setSelected] = useState("");
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const laboratory = selected || labs.data?.[0]?.id;
  const path = laboratory && `laboratories/${laboratory}/activities`;
  const laboratoryPicker = labs.data && labs.data.length > 1 ? <div className="attendee-form">
    <label htmlFor="activities-laboratory">Laboratorio</label>
    <select id="activities-laboratory" value={laboratory} onChange={(event) => setSelected(event.target.value)}>
      {labs.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
  </div> : null;

  return <StudentShell admin laboratoryName={labs.data?.find(({ id }) => id === laboratory)?.name}>
    {path ? <LaboratoryActivities key={path} path={path} laboratoryPicker={laboratoryPicker} /> : <>
      <ActivityListHeading />
      {labs.data ? <p>No tiene laboratorios asignados.</p>
        : <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
    </>}
  </StudentShell>;
}
