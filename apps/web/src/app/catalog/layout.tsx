import type { ReactNode } from "react";
import { CatalogHeader } from "./catalog-header";
import "./catalog.css";

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="catalog-shell">
      <CatalogHeader />
      <main className="catalog-main" id="catalog-main" tabIndex={-1}>{children}</main>
      <footer className="catalog-footer">
        <span>AgendaLab</span>
        <span>Facultad de Ingeniería · Sede Bogotá</span>
      </footer>
    </div>
  );
}
