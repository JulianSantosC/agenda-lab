import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "../reservations/reservations.css";
import "./practices.css";

export const metadata = { title: "Mis prácticas | AgendaLab" };

export default function PracticesLayout({ children }: { children: ReactNode }) {
  return <StudentShell instructor>{children}</StudentShell>;
}
