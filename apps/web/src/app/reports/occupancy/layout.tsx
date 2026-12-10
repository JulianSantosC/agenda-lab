import type { ReactNode } from "react";
import "../../reservations/reservations.css";
import "../../agenda/agenda.css";
import "../reports.css";
import "./occupancy.css";

export const metadata = { title: "Ocupación del laboratorio | AgendaLab" };

export default function OccupancyLayout({ children }: { children: ReactNode }) {
  return children;
}
