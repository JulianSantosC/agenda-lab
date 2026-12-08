import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";

export const metadata = { title: "Configuración del laboratorio | AgendaLab" };

export default function LaboratorySettingsLayout({ children }: { children: ReactNode }) {
  return <StudentShell admin>{children}</StudentShell>;
}
