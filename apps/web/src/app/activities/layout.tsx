import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";
import "./activities.css";

export const metadata = { title: "Actividades del laboratorio | AgendaLab" };

export default function ActivitiesLayout({ children }: { children: ReactNode }) {
  return <StudentShell admin>{children}</StudentShell>;
}
