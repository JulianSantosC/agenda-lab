import type { ReactNode } from "react";
import { CatalogHeader } from "./catalog-header";
import "./catalog.css";

export function StudentShell({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  return (
    <div className={admin ? "catalog-shell admin-shell" : "catalog-shell"}>
      <CatalogHeader admin={admin} />
      <main className="catalog-main" id="catalog-main" tabIndex={-1}>{children}</main>
      <footer className="catalog-footer">
        <span>AgendaLab</span>
        <span>Facultad de Ingeniería · Sede Bogotá</span>
      </footer>
    </div>
  );
}
