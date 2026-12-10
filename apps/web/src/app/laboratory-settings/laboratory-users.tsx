"use client";

import { useEffect, useRef, useState } from "react";
import { mutateCatalogData } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";

const roles = {
  student: "Estudiante",
  instructor: "Docente/Monitor",
  laboratory_admin: "Administrador del laboratorio",
};
type Role = keyof typeof roles;
type User = { publicId: string; fullName: string; email: string; role: Role };

export function LaboratoryUsers({ path }: { path: string }) {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<User>();
  const [notice, setNotice] = useState("");
  const editButton = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const profile = useCatalogData<Pick<User, "publicId">>("auth/me");
  const users = useCatalogData<User[]>(search ? `${path}?search=${encodeURIComponent(search)}` : null);

  return <section id="laboratory-users" className="laboratory-users catalog-card" aria-labelledby="laboratory-users-title" tabIndex={-1}>
    <h2 id="laboratory-users-title">Usuarios y roles</h2>
    <form onSubmit={(event) => {
      event.preventDefault();
      const term = input.trim();
      if (!term) return;
      setNotice("");
      if (term === search) users.retry();
      else setSearch(term);
    }}>
      <div className="laboratory-field">
        <label htmlFor="laboratory-user-search">Nombre o correo institucional</label>
        <input ref={searchField} id="laboratory-user-search" type="search" value={input} maxLength={255} required
          pattern=".*\S.*" title="Escriba un nombre o correo institucional." aria-describedby="laboratory-user-search-help"
          onChange={(event) => setInput(event.target.value)} />
        <p id="laboratory-user-search-help" className="catalog-muted">Busque al personal del laboratorio por nombre o correo. Para una cuenta sin vincular, escriba el correo institucional completo.</p>
      </div>
      <button className="catalog-button" type="submit">Buscar usuarios</button>
    </form>
    <p role="status" className={notice ? "laboratory-alert" : undefined} data-kind={notice ? "success" : undefined}>
      {notice || (users.loading ? "Buscando usuarios…" : users.data?.length === 0 ? "No encontramos usuarios con esa búsqueda." : "")}
    </p>
    {users.error && <QueryFeedback error={users.error} retry={users.retry}>Buscando usuarios…</QueryFeedback>}
    {!!users.data?.length && <ul className="laboratory-user-results">
      {users.data.map((user) => <li key={user.publicId}>
        <div>
          <strong>{user.fullName}</strong>
          <div>{user.email}</div>
          <div className="catalog-muted">{roles[user.role]}</div>
        </div>
        <button type="button" className="catalog-button secondary" disabled={!profile.data}
          aria-label={`Cambiar rol de ${user.fullName}`}
          onClick={(event) => { editButton.current = event.currentTarget; setEditing(user); }}>Cambiar rol</button>
      </li>)}
    </ul>}
    {profile.error && <QueryFeedback error={profile.error} retry={profile.retry}>Consultando su perfil…</QueryFeedback>}
    {editing && <ChangeRoleDialog user={editing} path={path} onClose={(refresh) => {
      setEditing(undefined);
      if (refresh) { users.retry(); searchField.current?.focus(); }
      else editButton.current?.focus();
    }} onSaved={(user) => {
      if (user.publicId === profile.data?.publicId && user.role !== "laboratory_admin") {
        window.location.replace(user.role === "instructor" ? "/reviews" : "/catalog");
        return;
      }
      setEditing(undefined);
      setNotice(`Se cambió el rol de ${user.fullName} a ${roles[user.role]}.`);
      users.retry();
      searchField.current?.focus();
    }} />}
  </section>;
}

function ChangeRoleDialog({ user, path, onClose, onSaved }: {
  user: User;
  path: string;
  onClose: (refresh: boolean) => void;
  onSaved: (user: User) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const [role, setRole] = useState<Role>(user.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    heading.current?.focus();
  }, []);

  function close() {
    if (inFlight.current) return;
    dialog.current?.close();
    onClose(Boolean(error));
  }

  async function save() {
    if (inFlight.current || role === user.role) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await mutateCatalogData<User>(`${path}/${user.publicId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, expectedRole: user.role, email: user.email }),
      });
      dialog.current?.close();
      onSaved(saved);
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TypeError"
        ? failure.message : "No pudimos comprobar el cambio. Intente confirmar de nuevo.");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return <dialog ref={dialog} className="reservation-dialog laboratory-role-dialog" aria-labelledby="change-role-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <h2 ref={heading} tabIndex={-1} id="change-role-title">Cambiar rol</h2>
    <p><strong>{user.fullName}</strong><br />{user.email}</p>
    <p>Rol actual <strong>{roles[user.role]}</strong></p>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="laboratory-field">
        <label htmlFor="new-laboratory-role">Nuevo rol</label>
        <select id="new-laboratory-role" value={role} disabled={busy} onChange={(event) => {
          setRole(event.target.value as Role);
          setError("");
        }}>
          {Object.entries(roles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="reservation-actions">
        <button type="button" className="catalog-button secondary" onClick={close} disabled={busy}>Cancelar</button>
        <button type="submit" className="catalog-button" disabled={busy || role === user.role}>
          {busy ? "Guardando…" : "Confirmar cambio"}
        </button>
      </div>
    </form>
  </dialog>;
}
