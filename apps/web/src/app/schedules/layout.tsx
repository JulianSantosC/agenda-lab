import type { ReactNode } from "react";
import "../activities/activities.css";
import "../reservations/reservations.css";
import "../agenda/agenda.css";
import "../blocks/blocks.css";
import "./schedules.css";

export const metadata = { title: "Horarios de reserva | AgendaLab" };

export default function SchedulesLayout({ children }: { children: ReactNode }) {
  return children;
}
