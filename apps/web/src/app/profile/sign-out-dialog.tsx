"use client";

import { useRef, useState, type FormEvent } from "react";

export function SignOutDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function signOut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      if (response.ok || response.status === 401) {
        window.location.replace("/");
        return;
      }
    } catch {
      // Keep the confirmation open so the user can retry.
    }
    setPending(false);
    setError(true);
  }

  return (
    <>
      <button type="button" className="catalog-button" aria-haspopup="dialog" aria-controls="sign-out-dialog"
        onClick={() => {
          setError(false);
          dialog.current?.showModal();
        }}>Cerrar sesión</button>
      <dialog ref={dialog} id="sign-out-dialog" className="reservation-dialog sign-out-dialog"
        aria-labelledby="sign-out-title" aria-describedby="sign-out-description"
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <h2 id="sign-out-title">¿Cerrar sesión?</h2>
        <p className="catalog-muted" id="sign-out-description">Saldrá de AgendaLab en este dispositivo. Para volver a entrar, ingrese de nuevo con su cuenta institucional @unal.edu.co.</p>
        {error && <p className="form-error" role="alert">No pudimos cerrar la sesión. Inténtelo de nuevo.</p>}
        <form className="reservation-actions" onSubmit={signOut}>
          <button type="button" className="catalog-button secondary" autoFocus disabled={pending}
            onClick={() => dialog.current?.close()}>Cancelar</button>
          <button type="submit" className="catalog-button" aria-disabled={pending}>
            {pending ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
        </form>
      </dialog>
    </>
  );
}
