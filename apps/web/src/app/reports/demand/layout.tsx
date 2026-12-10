import type { ReactNode } from "react";
import "../../reservations/reservations.css";
import "../../agenda/agenda.css";
import "../reports.css";
import "./demand.css";

export const metadata = { title: "Demanda | AgendaLab" };

export default function DemandLayout({ children }: { children: ReactNode }) {
  return children;
}