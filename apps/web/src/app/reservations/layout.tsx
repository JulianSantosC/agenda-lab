import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "./reservations.css";

export const metadata = { title: "Mis reservas | AgendaLab" };

export default function ReservationsLayout({ children }: { children: ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
