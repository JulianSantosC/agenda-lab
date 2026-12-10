import type { ReactNode } from "react";
import "../../reservations/reservations.css";
import "../../agenda/agenda.css";
import "../reports.css";
import "./export.css";

export const metadata = { title: "Exportar datos | AgendaLab" };

export default function ExportLayout({ children }: { children: ReactNode }) {
  return children;
}