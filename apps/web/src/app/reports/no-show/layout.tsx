import type { ReactNode } from "react";
import "../../reservations/reservations.css";
import "../../agenda/agenda.css";
import "../reports.css";
import "./no-show.css";

export const metadata = { title: "Inasistencia | AgendaLab" };

export default function NoShowLayout({ children }: { children: ReactNode }) {
  return children;
}
