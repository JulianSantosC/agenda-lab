"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { AccountProfile } from "../profile/account-profile";
import { AccountLink } from "./account-link";
import { CatalogNav } from "./catalog-nav";
import { useCatalogData } from "./use-catalog-data";
import "./catalog.css";

export function StudentShell({ children, admin = false, instructor = false, roleAware = false, laboratoryName }: {
  children: ReactNode; admin?: boolean; instructor?: boolean; roleAware?: boolean; laboratoryName?: string;
}) {
  const pathname = usePathname();
  const { data: profile } = useCatalogData<AccountProfile>("auth/me");
  const administrative = admin || (roleAware && profile?.role === "laboratory_admin");
  return (
    <div className={administrative ? "catalog-shell admin-shell" : "catalog-shell"}>
      <CatalogNav admin={administrative} instructor={instructor || profile?.role === "instructor"} laboratoryName={laboratoryName} profile={profile} />
      <main className="catalog-main" id="main-content" tabIndex={-1}>
        {administrative && <div className="admin-account">
          <AccountLink profile={profile} current={pathname === "/profile"} />
        </div>}
        {children}
      </main>
    </div>
  );
}
