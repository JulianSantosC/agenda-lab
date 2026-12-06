import type { ReactNode } from "react";
import { StudentShell } from "./student-shell";

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
