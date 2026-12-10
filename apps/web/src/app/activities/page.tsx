"use client";


import { Fragment, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { mutateCatalogData, type Activity } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { StudentShell } from "../catalog/student-shell";
import { useCatalogData } from "../catalog/use-catalog-data";
import { ActivityCancellationDialog } from "./activity-cancellation-dialog";
import { EquipmentList } from "./equipment-list";

const minutesPerHour = 60;
const trainingInstructions = "Cree la capacitación como una actividad de tipo «Capacitación» y asóciela a esta práctica. Puede hacerlo ahora o más adelante, cuando un estudiante la solicite.";

function fieldValidationMessage(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const label = field.labels?.[0]?.firstChild?.textContent?.trim() ?? "Campo";
  const { validity } = field;
  if (validity.valueMissing) return `${label}: complete este campo.`;
  if (field instanceof HTMLInputElement && field.type === "number") {
    if (validity.rangeUnderflow) return `${label}: ingrese un valor mayor o igual a ${field.min}.`;
    if (validity.rangeOverflow) return `${label}: ingrese un valor menor o igual a ${field.max}.`;
    if (validity.stepMismatch) return `${label}: ingrese un número entero.`;
    if (validity.badInput) return `${label}: ingrese un número válido.`;
  }
  return `${label}: revise el valor ingresado.`;
}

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
  type: "normal" | "training"; trainingForActivityId: string | null;
  active: boolean; cancelledAt: string | null; instructorId: string | null; revision: number; ruleVersion: string;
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

function ActivityForm({ path, management, activity, practice, cancel, saved, cancelled }: {
  path: string; management: Management; activity?: ManagedActivity; practice?: ManagedActivity;
  cancel: () => void; saved: (activity: ManagedActivity, created: boolean) => void; cancelled: (count: number) => void;
}) {
  const [type, setType] = useState(activity?.type ?? (practice ? "training" : "normal"));
  const [parentId, setParentId] = useState(activity?.trainingForActivityId ?? practice?.id ?? "");
  const isTraining = type === "training";
  const availablePractices = management.activities.filter((candidate) =>
    candidate.type === "normal" && candidate.requiresTraining &&
    !candidate.cancelledAt && !management.activities.some((child) => !child.cancelledAt && child.trainingForActivityId === candidate.id));
  if (practice && !availablePractices.some(({ id }) => id === practice.id)) availablePractices.push(practice);
  const [requiresTraining, setRequiresTraining] = useState(activity?.requiresTraining ?? false);
  const hasTraining = activity && management.activities.some((candidate) =>
    !candidate.cancelledAt && candidate.trainingForActivityId === activity.id);
  const [endorsement, setEndorsement] = useState(activity?.requiresInstructorEndorsement ?? false);
  const [active, setActive] = useState(activity?.active ?? true);
  const [impact, setImpact] = useState<Impact>();
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const equipmentDialogHost = useRef<HTMLDivElement>(null);
  const invalidControl = useRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const cancellationTrigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  useEffect(() => { heading.current?.focus(); }, []);

  function clearFieldError() {
    const field = invalidControl.current;
    if (!field) return;
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-errormessage");
    invalidControl.current = null;
    setError("");
  }

  async function save(confirmation?: string) {
    if (pending.current || !form.current) return;
    clearFieldError();
    const invalid = form.current.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      "input:invalid, select:invalid, textarea:invalid",
    );
    if (invalid) {
      invalidControl.current = invalid;
      invalid.setAttribute("aria-invalid", "true");
      invalid.setAttribute("aria-errormessage", "activity-form-error");
      setError(fieldValidationMessage(invalid));
      invalid.focus();
      return;
    }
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
      ...restrictions, maxUsesPerSlot: maxUsesPerSlot ? Number(maxUsesPerSlot) : undefined,
      type, trainingForActivityId: isTraining ? parentId || null : null,
      name: fields.get("name"), description: fields.get("description"), additionalNote: fields.get("additionalNote"),
      providedEquipment: fields.get("providedEquipment"), requiredEquipment: fields.get("requiredEquipment"),
      durationMinutes, minAttendees: isTraining ? 1 : Number(fields.get("minAttendees")),
      maxAttendees: Number(fields.get("maxAttendees")), active, instructorId: fields.get("instructorId"),
      ...Object.fromEntries(requirements.map(([key]) => [key, fields.get(key) === "yes"])),
      ...(isTraining && { requiresAdminApproval: true, requiresTraining: false, requiresInstructorEndorsement: false }),
      revision: activity?.revision, confirmation,
    };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await mutateCatalogData<Impact | { status: "saved"; activity: ManagedActivity }>(activity ? `${path}/${activity.id}` : path, {
        method: activity ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (result.status === "confirmation_required") setImpact(result);
      else saved(result.activity, !activity);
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
        <span aria-current="page">{activity ? "Editar actividad" : isTraining ? "Nueva capacitación" : "Nueva actividad"}</span>
      </nav>
      <h1 ref={heading} tabIndex={-1}>{activity ? "Editar actividad" : isTraining ? "Nueva capacitación" : "Nueva actividad"}</h1>
      <p className="catalog-muted">Los campos con * son obligatorios.</p>
    </header>
    <form ref={form} className="activity-form" noValidate onInput={(event) => {
      if (event.target === invalidControl.current) clearFieldError();
    }} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {error && !impact && <p id="activity-form-error" className="form-error" role="alert">{error}</p>}
      <fieldset disabled={busy} className="catalog-card activity-fields" aria-labelledby="activity-details">
        <h2 id="activity-details">Información básica</h2>
        <label>Tipo de actividad
          <select value={type} disabled={Boolean(activity || practice)} onChange={(event) => setType(event.target.value as ManagedActivity["type"])}>
            <option value="normal">Actividad</option>
            <option value="training">Capacitación</option>
          </select>
        </label>
        {isTraining && (activity ? <p>Actividad asociada: {
          management.activities.find(({ id }) => id === parentId)?.name ?? "Sin actividad asociada"
        }</p> : <label>Actividad asociada <span aria-hidden="true">*</span>
          <select required value={parentId} onChange={(event) => setParentId(event.target.value)}>
            <option value="">Seleccione una actividad</option>
            {availablePractices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          {!availablePractices.length && <span className="catalog-muted">Cree primero una actividad que requiera capacitación.</span>}
        </label>)}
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
          {!isTraining && <label>Mínimo de participantes <span aria-hidden="true">*</span>
            <input name="minAttendees" type="number" min={1} max={management.capacity} required defaultValue={activity?.minAttendees ?? 1}
              aria-describedby="activity-min-help" />
            <span className="catalog-muted" id="activity-min-help">Debe ser 1 o más.</span>
          </label>}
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
          {!isTraining && <>
          <YesNo name="requiresTraining" label="¿Requiere capacitación previa?" initial={activity?.requiresTraining}
            onChange={setRequiresTraining} />
          <YesNo name="requiresInstructorEndorsement" label="¿Requiere aval docente?" initial={activity?.requiresInstructorEndorsement}
            onChange={setEndorsement} />
          <YesNo name="requiresAdminApproval" label="¿Requiere aprobación del administrador?" initial={activity?.requiresAdminApproval} />
          </>}
          {isTraining && <p>La capacitación admite inscripciones individuales y requiere aprobación del administrador.</p>}
        </div>
        {!isTraining && <div role="status" className="activity-training-notice">
          {requiresTraining && !hasTraining && <div className="activity-information">
            <strong>Capacitación previa requerida</strong>
            <p>{trainingInstructions}</p>
          </div>}
        </div>}
        {!isTraining && endorsement && <label>Docente o monitor que revisa el aval <span aria-hidden="true">*</span>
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
          Se aplican solo a las reservas nuevas. {!isTraining && "La aprobación del administrador se define en «Requisitos»."}
          {" "}Los valores en horas se redondean al minuto más cercano.
          {activity && ` Versión ${activity.ruleVersion}.`}
        </p>
        <div className="activity-grid">
          {timeRestrictions.map(([key, label, initial, help]) => <Fragment key={key}>
            {!isTraining && key === "cancellationNoticeMinutes" && <label>Veces por franja {activity?.maxUsesPerSlot !== null && <span aria-hidden="true">*</span>}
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
      <EquipmentList title="Lo que proporciona el laboratorio" name="providedEquipment" initial={activity?.providedEquipment} disabled={busy} dialogHost={equipmentDialogHost}
        description="Equipos, herramientas y materiales que entrega el laboratorio. Es informativo." />
      <EquipmentList title="Lo que debe traer el estudiante" name="requiredEquipment" initial={activity?.requiredEquipment} disabled={busy} dialogHost={equipmentDialogHost}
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
        {activity && <button ref={cancellationTrigger} type="button" className="catalog-button secondary" disabled={busy}
          onClick={() => setCancelling(true)}>Cancelar actividad definitivamente</button>}
        <button type="button" className="catalog-button secondary" disabled={busy} onClick={cancel}>{practice ? "Crear capacitación después" : "Cancelar"}</button>
        <button ref={submit} type="submit" className="catalog-button" disabled={busy}>Guardar actividad</button>
      </div>
    </form>
    <div ref={equipmentDialogHost} />
    {impact && <ImpactDialog impact={impact} busy={busy} error={error}
      onClose={() => { setImpact(undefined); setError(""); requestAnimationFrame(() => submit.current?.focus()); }}
      onConfirm={() => void save(impact.confirmation)} />}
    {activity && cancelling && <ActivityCancellationDialog name={activity.name} path={`${path}/${activity.id}`}
      onClose={() => { setCancelling(false); requestAnimationFrame(() => cancellationTrigger.current?.focus()); }} onCancelled={cancelled} />}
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
  const [cancelling, setCancelling] = useState<ManagedActivity>();
  const [practice, setPractice] = useState<ManagedActivity>();
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const listTitle = useRef<HTMLHeadingElement>(null);
  const activities = management.data?.activities.filter((activity) =>
    (status === "all" || status === (activity.cancelledAt ? "cancelled" : activity.active ? "active" : "inactive"))
    && activity.name.toLocaleLowerCase("es-CO").includes(search.trim().toLocaleLowerCase("es-CO"))) ?? [];
  const activeCount = activities.filter(({ active }) => active).length;

  function backToList() {
    if (practice) {
      setNotice("La actividad ya está guardada. Cuando vaya a crear su capacitación, elija «Nueva actividad», seleccione «Capacitación» y asóciela a la práctica.");
      management.retry();
    }
    setPractice(undefined);
    setEditing(null);
    requestAnimationFrame(() => listTitle.current?.focus());
  }

  return <>
    <div role="status">
      {notice && <div className="activity-information">
        {practice && <strong>Capacitación pendiente de crear</strong>}
        <p>{notice}</p>
      </div>}
    </div>
    {!editing && <>
      <ActivityListHeading headingRef={listTitle} />
      {laboratoryPicker}
    </>}
    {management.data ? editing ? <ActivityForm key={practice?.id ?? "activity"} path={path} management={management.data}
      activity={editing === "new" ? undefined : editing}
      practice={practice} cancel={backToList} cancelled={() => {
        setNotice("La actividad quedó cancelada definitivamente.");
        management.retry();
        backToList();
      }} saved={(savedActivity, created) => {
        if (created && savedActivity.type === "normal" && savedActivity.requiresTraining) {
          setNotice(`Se guardó la actividad «${savedActivity.name}». ${trainingInstructions}`);
          setPractice(savedActivity);
          return;
        }
        setNotice(savedActivity.type === "training" ? "Se guardó la capacitación." : "Se guardó la actividad.");
        setPractice(undefined);
        setEditing(null);
        management.retry();
        requestAnimationFrame(() => document.getElementById("activity-page-title")?.focus());
      }} />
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
              <option value="cancelled">Canceladas</option>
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
                  <th scope="row">{activity.name}{activity.type === "training" && <small className="catalog-muted"> · Capacitación</small>}</th>
                  <td>{formatListDuration(activity.durationMinutes)}</td>
                  <td>{activity.type === "training" ? `Hasta ${activity.maxAttendees}` : activity.minAttendees === activity.maxAttendees
                    ? activity.minAttendees : `${activity.minAttendees} – ${activity.maxAttendees}`}</td>
                  <td><span className="activity-status" data-active={activity.active}>
                    {activity.cancelledAt ? "Cancelada" : activity.active ? "Activa" : "Inactiva"}
                  </span></td>
                  <td>{!activity.cancelledAt && <>
                    <button className="activity-edit" type="button" aria-label={`Editar ${activity.name}`}
                      onClick={() => { setNotice(""); setEditing(activity); }}>Editar</button>
                    <button className="activity-edit" type="button" aria-label={`Cancelar actividad ${activity.name}`}
                      onClick={() => { setNotice(""); setCancelling(activity); }}>Cancelar</button>
                  </>}</td>
                </tr>)}
              </tbody>
            </table>
          </div>}
      </section> : <QueryFeedback error={management.error} retry={management.retry}>Consultando las actividades…</QueryFeedback>}
    {cancelling && <ActivityCancellationDialog path={`${path}/${cancelling.id}`} name={cancelling.name}
      onClose={() => setCancelling(undefined)} onCancelled={(count) => {
        setNotice(count ? `Actividad cancelada. Reservas canceladas: ${count}.` : "Actividad cancelada.");
        setCancelling(undefined);
        management.retry();
        requestAnimationFrame(() => listTitle.current?.focus());
      }} />}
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
