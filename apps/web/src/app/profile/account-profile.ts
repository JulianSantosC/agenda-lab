export const accountRoleLabels = {
  student: "Estudiante",
  instructor: "Docente o monitor",
  laboratory_admin: "Administrador del laboratorio",
};

export interface AccountProfile {
  fullName: string;
  email: string;
  role: keyof typeof accountRoleLabels | null;
}
