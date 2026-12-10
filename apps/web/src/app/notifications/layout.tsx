import type { ReactNode } from "react";
import { StudentShell } from "../catalog/student-shell";

export const metadata = { title: "Notificaciones | AgendaLab" };

export default function NotificationsLayout({ children }: { children: ReactNode }) {
  return <StudentShell roleAware>{children}</StudentShell>;
}
