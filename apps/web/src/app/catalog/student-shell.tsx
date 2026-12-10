"use client";

import type { ReactNode } from "react";
import { CatalogNav } from "./catalog-nav";
import { useCatalogData } from "./use-catalog-data";
import "./catalog.css";

export function StudentShell({ children, admin = false, instructor = false, roleAware = false, laboratoryName }: {
  children: ReactNode; admin?: boolean; instructor?: boolean; roleAware?: boolean; laboratoryName?: string;
}) {
  const { data: profile } = useCatalogData<{ role: string }>(roleAware ? "auth/me" : null);
  const administrative = admin || profile?.role === "laboratory_admin";
  return (
    <div className={administrative ? "catalog-shell admin-shell" : "catalog-shell"}>
      <CatalogNav admin={administrative} instructor={instructor || profile?.role === "instructor"} laboratoryName={laboratoryName} />
      <main className="catalog-main" id="main-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
