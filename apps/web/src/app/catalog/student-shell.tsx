import type { ReactNode } from "react";
import { CatalogNav } from "./catalog-nav";
import "./catalog.css";

export function StudentShell({ children, admin = false, instructor = false, laboratoryName }: { children: ReactNode; admin?: boolean; instructor?: boolean; laboratoryName?: string }) {
  return (
    <div className={admin ? "catalog-shell admin-shell" : "catalog-shell"}>
      <CatalogNav admin={admin} instructor={instructor} laboratoryName={laboratoryName} />
      <main className="catalog-main" id="main-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
