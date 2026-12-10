"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { MaintenanceBlocks } from "../blocks/maintenance-blocks";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { StudentShell } from "../catalog/student-shell";
import { useCatalogData } from "../catalog/use-catalog-data";
import { clock, dayNames, findProblems, formatDate, monday, ScheduleCalendar,
  type Activity, type DateException, type Schedule, type WeeklyBlock } from "./schedule-calendar";

const tabs = [
  { id: "weekly", label: "Horario semanal", short: "Semanal" },
  { id: "exceptions", label: "Excepciones por fecha", short: "Excepciones" },
  { id: "maintenance", label: "Bloqueos por mantenimiento", short: "Bloqueos" },
] as const;
type Tab = typeof tabs[number]["id"];
type Confirmation = { confirmation: string; affected: { id: string; status: string; reference: string | null; startsAt: string }[] };

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", dateStyle: "short" }).format(new Date());

export default function SchedulesPage() {
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const lab = labs.data?.find(({ id }) => id === selectedLab) ?? labs.data?.[0];
  return <StudentShell admin laboratoryName={lab?.name}>
    <div className="schedule-page">
      <p className="schedule-breadcrumb">Administración › Horarios</p>
      <h1>Horarios de reserva</h1>
      <p className="catalog-muted">Defina por actividad cuándo se puede reservar. El sistema genera las franjas automáticamente.</p>
      {labs.data && labs.data.length > 1 && <label className="schedule-field">Laboratorio
        <select value={lab?.id ?? ""} onChange={(event) => setSelectedLab(event.target.value)}>
          {labs.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {lab ? <LaboratorySchedules key={lab.id} laboratoryId={lab.id} /> : labs.data
        ? <p>Su cuenta no tiene un laboratorio asignado.</p>
        : <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
    </div>
  </StudentShell>;
}

function LaboratorySchedules({ laboratoryId }: { laboratoryId: string }) {
  const [activityId, setActivityId] = useState("");
  const [tab, setTab] = useState<Tab>("weekly");
  const management = useCatalogData<{ activities: Activity[] }>(`laboratories/${laboratoryId}/activities`);
  const activities = management.data?.activities ?? [];
  const activity = activities.find(({ id }) => activityId === id) ?? activities[0];

  const tabNavigation = <nav className="schedule-tabs" aria-label="Configuración del horario">
    {tabs.map(({ id, label, short }) => <button type="button" key={id} aria-label={label}
      aria-current={id === tab ? "true" : undefined} onClick={() => setTab(id)}>
      <span className="schedule-wide">{label}</span><span className="schedule-narrow" aria-hidden="true">{short}</span>
    </button>)}
  </nav>;

  return <>
    {management.data ? activities.length > 0 && <label className="schedule-field schedule-activity-picker">Actividad
      <select value={activity?.id ?? ""} onChange={(event) => setActivityId(event.target.value)}>
        {activities.map(({ id, name, active }) => <option key={id} value={id}>{name}{active ? "" : " (Inactiva)"}</option>)}
      </select>
    </label> : <QueryFeedback error={management.error} retry={management.retry}>Consultando las actividades…</QueryFeedback>}
    {activity ? <ScheduleConfiguration key={activity.id} activity={activity} laboratoryId={laboratoryId} tab={tab} navigation={tabNavigation} />
      : <>{tabNavigation}{management.data && tab !== "maintenance" && <p>Cree una actividad para configurar su horario.</p>}</>}
    {tab === "maintenance" && <div className="schedule-panel"><MaintenanceBlocks laboratoryId={laboratoryId} /></div>}
  </>;
}

function ScheduleConfiguration({ activity, laboratoryId, tab, navigation }: { activity: Activity; laboratoryId: string; tab: Tab; navigation: ReactNode }) {
  const path = `laboratories/${laboratoryId}/activities/${activity.id}/schedule`;
  const query = useCatalogData<Schedule>(path);
  return query.data ? <ScheduleEditor activity={activity} initial={query.data} path={path} tab={tab} navigation={navigation} />
    : <>{navigation}<QueryFeedback error={query.error} retry={query.retry}>Consultando el horario…</QueryFeedback></>;
}

function ScheduleEditor({ activity, initial, path, tab, navigation }: { activity: Activity; initial: Schedule; path: string; tab: Tab; navigation: ReactNode }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [blockKeys, setBlockKeys] = useState(() => initial.blocks.map((_, index) => index));
  const nextBlockKey = useRef(initial.blocks.length);
  const [week, setWeek] = useState(() => monday(today()));
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [removed, setRemoved] = useState<DateException>();
  const [forceMajeure, setForceMajeure] = useState(false);
  const [forceReason, setForceReason] = useState("");
  const [durationEditor, setDurationEditor] = useState(false);
  const [durationText, setDurationText] = useState(String(initial.durationMinutes));
  const [durationError, setDurationError] = useState(false);
  const [validation, setValidation] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const dialog = useRef<HTMLDialogElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  const problems = findProblems(draft.blocks, draft.durationMinutes);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function changeBlock(index: number, values: Partial<WeeklyBlock>) {
    setDraft({ ...draft, blocks: draft.blocks.map((block, position) => position === index ? { ...block, ...values } : block) });
    setNotice("");
    setError("");
  }

  function addException(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || !reason.trim()) return setError("Ingrese la fecha y el motivo de la excepción.");
    if (draft.exceptions.some((entry) => entry.date === date)) return setError("Ya existe una excepción para esta fecha.");
    setDraft({ ...draft, exceptions: [...draft.exceptions, { date, reason: reason.trim() }].sort((a, b) => a.date.localeCompare(b.date)) });
    setWeek(monday(date));
    setDate("");
    setReason("");
    setError("");
    setNotice("Excepción agregada. Guarde los cambios para aplicarla.");
  }

  function closeConfirmation() {
    dialog.current?.close();
    setConfirmation(undefined);
    saveButton.current?.focus();
  }

  async function save(token?: string) {
    if (busy) return;
    setValidation(true);
    setNotice("");
    if (problems.length || (forceMajeure && !forceReason.trim())) {
      setError(problems[0]?.message ?? "Escriba el motivo de la excepción de causa mayor.");
      requestAnimationFrame(() => errorSummary.current?.focus());
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/${path}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft, ...(forceMajeure && { forceMajeureReason: forceReason.trim() }), ...(token && { confirmation: token }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.message === "string" ? result.message : "No pudimos guardar el horario.");
      if (result.status === "confirmation_required") {
        setConfirmation(result);
        if (dialog.current && !dialog.current.open) dialog.current.showModal();
        return;
      }
      setSaved(result.schedule);
      setDraft(result.schedule);
      setRemoved(undefined);
      setValidation(false);
      setForceMajeure(false);
      setForceReason("");
      closeConfirmation();
      setNotice(result.cancelled ? `Horario guardado. Reservas canceladas por causa mayor: ${result.cancelled}.` : "Horario guardado.");
    } catch (failure) {
      setError(failure instanceof Error && !["TypeError", "SyntaxError"].includes(failure.name)
        ? failure.message : "No pudimos guardar el horario. Inténtelo de nuevo.");
      if (!dialog.current?.open) requestAnimationFrame(() => errorSummary.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  const durationLabel = draft.durationMinutes % 60 === 0 ? `${draft.durationMinutes / 60} h` : `${draft.durationMinutes} min`;
  return <>
    <div className="schedule-duration">
      <p><span aria-hidden="true">ⓘ</span> Cada franja dura {durationLabel} (duración definida en la actividad).</p>
      <button type="button" className="catalog-button secondary" disabled={busy} aria-expanded={durationEditor} onClick={() => {
        setDurationText(String(draft.durationMinutes));
        setDurationError(false);
        setDurationEditor(!durationEditor);
      }}>Cambiar duración</button>
      {durationEditor && <form className="schedule-duration-form" noValidate onSubmit={(event) => {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem("duration") as HTMLInputElement;
        if (!field.validity.valid) {
          setDurationError(true);
          field.focus();
          return;
        }
        setDraft({ ...draft, durationMinutes: field.valueAsNumber });
        setDurationEditor(false);
      }}>
        <label className="schedule-field">Duración en minutos
          <input name="duration" type="number" min="1" max="1440" required value={durationText}
            aria-invalid={durationError || undefined} aria-describedby={durationError ? "schedule-duration-error" : undefined}
            onChange={(event) => { setDurationText(event.target.value); setDurationError(false); }} />
        </label>
        <button className="catalog-button secondary" disabled={busy}>Aplicar duración</button>
      </form>}
      {durationEditor && durationError && <p id="schedule-duration-error" className="form-error" role="alert">
        Ingrese una duración en minutos como un número entero entre 1 y 1440.
      </p>}
    </div>
    {navigation}
    {tab !== "maintenance" && <>
      {error && <div className="schedule-message schedule-error" role="alert" ref={errorSummary} tabIndex={-1}>
        <span className="schedule-error-icon" aria-hidden="true">×</span>
        <strong>{validation ? "No se guardó el horario" : "Revise la excepción"}</strong><p>{error}</p>
      </div>}
      {tab === "weekly" ? <>
        <section className="schedule-guide" aria-labelledby="schedule-guide-title">
          <h2 id="schedule-guide-title">¿Cómo se generan las franjas reservables?</h2>
          <ol>
            <li><strong>Días</strong><p>Marque los días en que se ofrece la actividad.</p></li>
            <li><strong>Bloque horario</strong><p>Indique desde qué hora y hasta qué hora se ofrece la actividad.</p></li>
            <li><strong>Franjas</strong><p>El sistema divide cada bloque en franjas de {durationLabel}. Los estudiantes reservan esas franjas.</p></li>
          </ol>
          <p className="catalog-muted">Registre los festivos y recesos en «Excepciones por fecha».</p>
        </section>
        <section className="schedule-panel" aria-labelledby="schedule-blocks-heading">
          <h2 id="schedule-blocks-heading">Bloques de horario</h2>
          <p className="catalog-muted">Edite los días y las horas de cada bloque. Use «Agregar bloque» para ofrecer otro rango. Los cambios se aplican al guardar.</p>
          {draft.blocks.map((block, index) => {
            const key = blockKeys[index];
            const invalidRange = validation && problems.find((problem) => problem.block === index && problem.overlap === undefined
              && problem.message.startsWith("El rango"));
            const missingDays = validation && !block.days.length;
            const conflict = validation && problems.some(({ block, overlap }) => overlap !== undefined && (block === index || overlap === index));
            return <fieldset className="schedule-block" key={key} aria-labelledby={`schedule-block-${key}`} data-error={Boolean(conflict)}>
              <div className="schedule-block-heading">
                <h3 id={`schedule-block-${key}`}>Bloque {index + 1}</h3>
                <button type="button" className="schedule-text-button" disabled={busy} aria-label={`Eliminar bloque ${index + 1}`} onClick={() => {
                  setBlockKeys(blockKeys.filter((_, position) => position !== index));
                  setDraft({ ...draft, blocks: draft.blocks.filter((_, position) => position !== index) });
                }}>Eliminar bloque</button>
              </div>
              <div aria-label="Días" role="group">
                <p className="catalog-muted">Días</p>
                <div className="schedule-days">{dayNames.map((day, dayIndex) => {
                  const value = dayIndex + 1;
                  const selected = block.days.includes(value);
                  return <button type="button" key={day} aria-label={day} aria-pressed={selected} disabled={busy}
                    onClick={() => changeBlock(index, { days: selected ? block.days.filter((date) => date !== value) : [...block.days, value].sort() })}>
                    {["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"][dayIndex]}
                  </button>;
                })}</div>
              </div>
              {missingDays && <p className="schedule-field-error">Seleccione al menos un día.</p>}
              <div className="schedule-time-fields">
                <TimeField label="Hora de inicio" value={block.start} onChange={(start) => changeBlock(index, { start })} disabled={busy} />
                <TimeField label="Hora de fin" value={block.end} onChange={(end) => changeBlock(index, { end })}
                  id={`schedule-end-${key}`} error={invalidRange ? invalidRange.message : undefined} disabled={busy} end />
              </div>
            </fieldset>;
          })}
          <button type="button" className="catalog-button secondary" disabled={busy || draft.blocks.length >= 336} onClick={() => {
            setBlockKeys([...blockKeys, nextBlockKey.current++]);
            setDraft({ ...draft, blocks: [...draft.blocks, { days: [], start: 480, end: 720 }] });
          }}>+ Agregar bloque</button>
        </section>
      </> : <section className="schedule-panel" aria-labelledby="schedule-exceptions-heading">
        <h2 id="schedule-exceptions-heading">Fechas sin franjas</h2>
        <p className="catalog-muted">Registre festivos, recesos y cierres. En estas fechas se suspende la oferta. Para cancelar reservas afectadas, marque el cambio como causa mayor.</p>
        <form className="schedule-exception-fields" onSubmit={addException}>
          <label className="schedule-field">Fecha
            <input type="date" min="2000-01-01" max="9999-12-31" value={date} required onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className="schedule-field">Motivo
            <input value={reason} maxLength={500} required onChange={(event) => setReason(event.target.value)} />
          </label>
          <button className="catalog-button secondary" disabled={busy || draft.exceptions.length >= 1000}>Agregar</button>
        </form>
        {removed && <div className="schedule-message schedule-success" role="status">
          <strong>Excepción eliminada</strong>
          <p>Se quitó la excepción del {formatDate(removed.date)}. Guarde los cambios para aplicarlos.</p>
          <button type="button" className="schedule-text-button" disabled={busy || draft.exceptions.some((entry) => entry.date === removed.date)} onClick={() => {
            setDraft({ ...draft, exceptions: [...draft.exceptions, removed].sort((a, b) => a.date.localeCompare(b.date)) });
            setRemoved(undefined);
          }}>Deshacer</button>
        </div>}
        {draft.exceptions.length > 0 ? <ul className="schedule-exceptions">{draft.exceptions.map((entry) => <li key={entry.date}>
          <span aria-hidden="true">▦</span>
          <div><strong>{formatDate(entry.date)}</strong><p className="catalog-muted">{entry.reason}</p></div>
          <button type="button" className="schedule-icon-button" aria-label={`Eliminar excepción del ${formatDate(entry.date)}`}
            disabled={busy} onClick={() => {
              setRemoved(entry);
              setDraft({ ...draft, exceptions: draft.exceptions.filter((other) => other.date !== entry.date) });
              setNotice("");
            }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
            </svg></button>
        </li>)}</ul> : <p className="catalog-muted">Todavía no hay excepciones registradas.</p>}
      </section>}
      <ScheduleCalendar activity={activity} schedule={draft} week={week} changeWeek={setWeek} problems={problems}
        showExceptions={tab === "exceptions"} />
      <section className="schedule-panel schedule-save" aria-label="Guardar configuración">
        <label className="schedule-force">
          <input type="checkbox" checked={forceMajeure} disabled={busy} onChange={(event) => setForceMajeure(event.target.checked)} />
          Aplicar como excepción de causa mayor
        </label>
        {forceMajeure && <label className="schedule-field">Motivo que recibirán las personas con reservas afectadas
          <textarea value={forceReason} disabled={busy} maxLength={500} rows={3} required onChange={(event) => setForceReason(event.target.value)} />
        </label>}
        {notice && <div className="schedule-message schedule-success" role="status">{notice}</div>}
        <button type="button" className="catalog-button" ref={saveButton} disabled={!dirty || busy || durationEditor}
          onClick={() => void save()}>{busy ? "Guardando…" : "Guardar cambios"}</button>
      </section>
    </>}
    <dialog className="schedule-dialog" ref={dialog} aria-labelledby="schedule-dialog-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) closeConfirmation(); }}>
      {confirmation && <>
        <div className="schedule-block-heading">
          <h2 id="schedule-dialog-title">Guardar el nuevo horario</h2>
          <button type="button" className="schedule-icon-button" aria-label="Cerrar confirmación" disabled={busy} onClick={closeConfirmation}>×</button>
        </div>
        <p>Reservas futuras afectadas por el cambio en «{activity.name}» ({confirmation.affected.length}).</p>
        <div className={`schedule-message ${forceMajeure ? "schedule-warning" : "schedule-info"}`}>
          <strong>{forceMajeure ? "Cancelación por causa mayor" : "Las reservas ya hechas se mantienen"}</strong>
          <p>{forceMajeure ? "Las reservas indicadas se cancelarán y sus titulares recibirán el motivo. Si se cancela una capacitación, también se cancelarán las prácticas asociadas."
            : "El nuevo horario aplica a las nuevas reservas. Las reservas existentes conservan su horario."}</p>
          {forceMajeure && <p>{forceReason}</p>}
        </div>
        {forceMajeure && <ul className="block-affected">{confirmation.affected.map(({ id, reference, startsAt }) =>
          <li key={id}>{reference ? `${reference} · ` : ""}{formatDateTime(startsAt)}</li>)}</ul>}
        {error && <p className="schedule-field-error" role="alert">{error}</p>}
        <div className="schedule-dialog-actions">
          <button type="button" className="catalog-button secondary" disabled={busy} onClick={closeConfirmation}>Cancelar</button>
          <button type="button" className="catalog-button" disabled={busy} onClick={() => void save(confirmation.confirmation)}>
            {forceMajeure ? "Guardar y cancelar reservas" : "Guardar nuevo horario"}
          </button>
        </div>
      </>}
    </dialog>
  </>;
}

function TimeField({ label, value, onChange, id, error, disabled, end = false }: { label: string; value: number;
  onChange: (value: number) => void; id?: string; error?: string; disabled: boolean; end?: boolean }) {
  const inputId = useId();
  const [custom, setCustom] = useState(false);
  const options = Array.from({ length: 96 }, (_, index) => (index + Number(end)) * 15);
  if (!options.includes(value)) options.push(value);
  const timeValue = `${String(Math.floor(value / 60) % 24).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  return <div className="schedule-field">
    <label htmlFor={inputId}>{label}</label>
    <select id={inputId} value={custom ? "custom" : value} disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={error && id ? id : undefined}
      onChange={(event) => {
        const next = event.target.value;
        setCustom(next === "custom");
        if (next !== "custom") onChange(Number(next));
      }}>
      {options.sort((a, b) => a - b).map((minute) =>
        <option key={minute} value={minute}>{minute === 1440 ? "12:00 a. m. del día siguiente" : clock(minute)}</option>)}
      <option value="custom">Otra hora…</option>
    </select>
    {custom && <input type="time" aria-label={`${label} personalizada`} value={timeValue} disabled={disabled}
      onChange={(event) => {
        if (!event.target.value) return;
        const [hours, minutes] = event.target.value.split(":").map(Number);
        onChange(hours * 60 + minutes);
      }} />}
    {error && <span className="schedule-field-error" id={id}>{error}</span>}
  </div>;
}
