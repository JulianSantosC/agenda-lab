import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "../reservations/reservations.css";
import "../agenda/agenda.css";
import "./blocks.css";

export const metadata = { title: "Bloqueos del laboratorio | AgendaLab" };

export default function BlocksLayout({ children }: { children: ReactNode }) {
  return <StudentShell admin>{children}</StudentShell>;
}