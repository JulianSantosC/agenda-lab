import type { ReactNode } from "react";
import { CatalogNav } from "./catalog-nav";
import "./catalog.css";

export function StudentShell({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  return (
    <div className={admin ? "catalog-shell admin-shell" : "catalog-shell"}>
      <CatalogNav admin={admin} />
      <main className="catalog-main" id="main-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
