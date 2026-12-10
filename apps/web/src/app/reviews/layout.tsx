import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "../reservations/reservations.css";
import "./reviews.css";

export const metadata = { title: "Solicitudes de reserva | AgendaLab" };

export default function ReviewsLayout({ children }: { children: ReactNode }) {
  return <StudentShell roleAware>{children}</StudentShell>;
}
