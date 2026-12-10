import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

export function EquipmentList({ title, description, name, initial, disabled, dialogHost }: {
  title: string; description: string; name: string; initial?: string | null; disabled: boolean; dialogHost: RefObject<HTMLDivElement | null>;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState("");
  const [error, setError] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const items = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    element?.showModal();
    field.current?.focus();
    return () => element?.close();
  }, [open]);

  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return <section className="catalog-card activity-fields activity-equipment" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    <p className="catalog-muted">{description}</p>
    <input type="hidden" name={name} value={value} />
    {items.length ? <ul className="activity-equipment-list">
      {items.map((element, index) => <li key={index}>
        <span>{element}</span>
        <button type="button" className="activity-remove-item" aria-label={`Quitar ${element}`} disabled={disabled}
          onClick={() => {
            setValue(items.filter((_, position) => position !== index).join("\n"));
            trigger.current?.focus();
          }}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 6h16M9 6V4h6v2M6 6l1 14h10l1-14" />
          </svg>
        </button>
      </li>)}
    </ul> : <p className="catalog-muted">Todavía no hay elementos.</p>}
    <button ref={trigger} type="button" className="catalog-button secondary" disabled={disabled}
      onClick={() => { setItem(""); setError(false); setOpen(true); }}>+ Agregar elemento</button>
    {open && dialogHost.current && createPortal(<dialog ref={dialog} className="reservation-dialog activity-item-dialog"
      aria-labelledby={`${id}-dialog`} onCancel={(event) => { event.preventDefault(); close(); }}>
      <h2 id={`${id}-dialog`}>Agregar elemento</h2>
      <p>{title}</p>
      <form onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const element = item.trim();
        if (!element) {
          setError(true);
          field.current?.focus();
          return;
        }
        setValue([...items, element].join("\n"));
        close();
      }}>
        <label htmlFor={`${id}-name`}>Nombre del elemento</label>
        <input ref={field} id={`${id}-name`} value={item} aria-invalid={error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => { setItem(event.target.value); setError(false); }} />
        {error && <p id={`${id}-error`} className="form-error" role="alert">Ingrese el nombre del elemento.</p>}
        <div className="reservation-actions">
          <button type="button" className="catalog-button secondary" onClick={close}>Cancelar</button>
          <button type="submit" className="catalog-button" disabled={disabled}>Agregar</button>
        </div>
      </form>
    </dialog>, dialogHost.current)}
  </section>;
}
