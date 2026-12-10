import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "../reservations/reservations.css";
import "./agenda.css";

export const metadata = { title: "Agenda del laboratorio | AgendaLab" };

export default function AgendaLayout({ children }: { children: ReactNode }) {
  return <StudentShell admin>{children}</StudentShell>;
}
