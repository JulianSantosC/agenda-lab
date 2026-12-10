import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "./profile.css";

export const metadata = { title: "Mi perfil | AgendaLab" };

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return <StudentShell roleAware>{children}</StudentShell>;
}
