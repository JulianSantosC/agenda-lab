"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CatalogRequestError, mutateCatalogData } from "../catalog/catalog-api";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";

export interface Laboratory {
  name: string;
  location: string | null;
  description: string | null;
  maxCapacity: number;
  dailyReservationLimit: number;
}

interface CapacityConflict {
  startsAt: string;
  endsAt: string;
  reservedPeople: number;
}

export const labels = {
  name: "Nombre del laboratorio",
  location: "Ubicación",
  description: "Descripción",
  maxCapacity: "Capacidad máxima de personas",
};
type Field = keyof typeof labels;
const fields = Object.keys(labels) as Field[];

function toDraft(laboratory: Laboratory) {
  return {
    name: laboratory.name,
    location: laboratory.location ?? "",
    description: laboratory.description ?? "",
    maxCapacity: String(laboratory.maxCapacity),
  };
}

function capacityError(value: string) {
  if (/^[+-]?\d+[.,]\d+$/.test(value)) return "La capacidad máxima debe ser un número entero.";
  if (!/^[+-]?\d+$/.test(value)) return "La capacidad máxima es obligatoria y debe ser un número entero.";
  if (Number(value) <= 0) return "La capacidad debe ser un número entero mayor que cero.";
  if (Number(value) > 2_147_483_647) return "Ingrese una capacidad de hasta 2.147.483.647 personas.";
}

export function SettingsDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      requestAnimationFrame(() => {
        if (trigger instanceof HTMLElement && document.activeElement === document.body) trigger.focus();
      });
    };
  }, []);
  return <dialog ref={dialog} className="laboratory-dialog" aria-labelledby="laboratory-dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <h2 id="laboratory-dialog-title">{title}</h2>
    {children}
  </dialog>;
}

export function LaboratoryForm({ path, laboratory, onAccessLost, onSaved }: {
  path: string; laboratory: Laboratory; onAccessLost: () => void; onSaved: () => void;
}) {
  const [saved, setSaved] = useState(() => toDraft(laboratory));
  const [draft, setDraft] = useState(saved);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [requestError, setRequestError] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<CapacityConflict[]>();
  const [discard, setDiscard] = useState(false);
  const pending = useRef(false);
  const dirty = fields.some((field) => draft[field] !== saved[field]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!dirty || pending.current) return;
    const changes: Record<string, string | number> = {};
    const invalid: Partial<Record<Field, string>> = {};
    for (const field of fields) {
      if (draft[field] === saved[field]) continue;
      const value = draft[field].trim();
      const error = field === "maxCapacity" ? capacityError(value) :
        value ? undefined : `Ingrese un valor para «${labels[field]}».`;
      if (error) invalid[field] = error;
      else changes[field] = field === "maxCapacity" ? Number(value) : value;
    }
    setErrors(invalid);
    setRequestError("");
    setSavedNotice(false);
    const firstInvalid = fields.find((field) => invalid[field]);
    if (firstInvalid) {
      document.getElementById(`laboratory-${firstInvalid}`)?.focus();
      return;
    }

    pending.current = true;
    setBusy(true);
    try {
      const updated = await mutateCatalogData<Laboratory>(`${path}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const values = toDraft(updated);
      setSaved(values);
      setDraft(values);
      setSavedNotice(true);
      onSaved();
    } catch (error) {
      if (error instanceof CatalogRequestError) {
        if ([403, 404].includes(error.status)) onAccessLost();
        else if (error.status === 409 && error.body?.code === "LABORATORY_CAPACITY_CONFLICT" &&
          Array.isArray(error.body.affectedSlots)) setConflicts(error.body.affectedSlots);
        else setRequestError(error.message);
      } else setRequestError("No pudimos confirmar el cambio. Inténtelo de nuevo.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <div aria-live="polite">
      {savedNotice && <div className="laboratory-alert" data-kind="success">
        <strong>Cambios guardados</strong>
        <p>La configuración del laboratorio se actualizó correctamente.</p>
      </div>}
      {busy && <p>Guardando cambios…</p>}
    </div>
    {(requestError || Object.values(errors).some(Boolean)) && <div className="laboratory-alert" data-kind="error" role="alert">
      <strong>No se pudieron guardar los cambios</strong>
      <p>{requestError || "Revise los campos marcados e inténtelo de nuevo."}</p>
    </div>}
    <form className="catalog-card laboratory-form" aria-label="Datos generales" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h2>Datos generales</h2>
      <div className="laboratory-fields">
        {fields.map((field) => {
          const id = `laboratory-${field}`;
          const capacity = field === "maxCapacity";
          const description = field === "description";
          const props = {
            id,
            value: draft[field],
            readOnly: busy,
            "aria-invalid": !!errors[field] || undefined,
            "aria-describedby": [capacity && `${id}-help`, errors[field] && `${id}-error`].filter(Boolean).join(" ") || undefined,
            onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              setDraft({ ...draft, [field]: event.target.value });
              setErrors({ ...errors, [field]: undefined });
              setRequestError("");
              setSavedNotice(false);
            },
          };
          return <div key={field} className={`laboratory-field laboratory-field-${field}`}>
            <label htmlFor={id}>{labels[field]}</label>
            {description ? <textarea rows={3} {...props} /> : <input inputMode={capacity ? "numeric" : undefined} {...props} />}
            {capacity && <p className="catalog-muted" id={`${id}-help`}>Número entero mayor que cero. Es el límite de personas por franja.</p>}
            {errors[field] && <p className="form-error" id={`${id}-error`}>{errors[field]}</p>}
          </div>;
        })}
      </div>
      <div className="reservation-actions">
        <button className="catalog-button secondary" type="button" disabled={busy || !dirty} onClick={() => setDiscard(true)}>Cancelar</button>
        <button className="catalog-button" type="submit" aria-disabled={busy || !dirty}>Guardar cambios</button>
      </div>
    </form>
    {discard && <SettingsDialog title="¿Salir sin guardar los cambios?" onClose={() => setDiscard(false)}>
      <p>Tiene cambios sin guardar en la configuración del laboratorio. Si sale ahora, se perderán.</p>
      <div className="reservation-actions">
        <button className="catalog-button secondary" onClick={() => setDiscard(false)}>Seguir editando</button>
        <button className="catalog-button" onClick={() => {
          setDraft(saved);
          setErrors({});
          setRequestError("");
          setDiscard(false);
          requestAnimationFrame(() => document.getElementById("laboratory-name")?.focus());
        }}>Salir sin guardar</button>
      </div>
    </SettingsDialog>}
    {conflicts && <SettingsDialog title="La nueva capacidad afecta reservas futuras" onClose={() => setConflicts(undefined)}>
      <p>Estas franjas superan la capacidad propuesta de {draft.maxCapacity.trim()} personas.</p>
      <ul className="laboratory-conflicts">
        {conflicts.map(({ startsAt, endsAt, reservedPeople }) => <li key={startsAt}>
          <span>{formatReservationDate(startsAt)} · {formatReservationTimeRange(startsAt, endsAt)}</span>
          <strong>{reservedPeople} personas reservadas</strong>
        </li>)}
      </ul>
      <p>La configuración y las reservas se mantienen. Revise la capacidad propuesta para guardar los cambios.</p>
      <div className="reservation-actions">
        <button className="catalog-button" onClick={() => {
          setConflicts(undefined);
          requestAnimationFrame(() => document.getElementById("laboratory-maxCapacity")?.focus());
        }}>Revisar capacidad</button>
      </div>
    </SettingsDialog>}
  </>;
}
