import type { ReactNode } from "react";
import "../../reservations/reservations.css";
import "../../agenda/agenda.css";
import "../reports.css";
import "./compliance.css";

export const metadata = { title: "Incumplimientos | AgendaLab" };

export default function ComplianceLayout({ children }: { children: ReactNode }) {
  return children;
}