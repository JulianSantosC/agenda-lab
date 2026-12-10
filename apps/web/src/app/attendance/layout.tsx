import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "../agenda/agenda.css";
import "../reservations/reservations.css";
import "./attendance.css";

export const metadata = { title: "Asistencia de la franja | AgendaLab" };

export default function AttendanceLayout({ children }: { children: ReactNode }) {
  return <StudentShell admin>{children}</StudentShell>;
}
