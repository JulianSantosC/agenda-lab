import { INSTRUCTOR_ROLE_NAME, isLaboratoryAdmin, STUDENT_ROLE_NAME } from '../services/user-identity.service';

export const managedRoles = ['student', 'instructor', 'laboratory_admin'] as const;
export type ManagedRole = typeof managedRoles[number];

export const roleNames: Record<ManagedRole, string> = {
  student: STUDENT_ROLE_NAME,
  instructor: INSTRUCTOR_ROLE_NAME,
  laboratory_admin: 'Administrador del laboratorio',
};

export function managedRole(name: string): ManagedRole | null {
  if (isLaboratoryAdmin(name)) return 'laboratory_admin';
  if (name === INSTRUCTOR_ROLE_NAME) return 'instructor';
  return name === STUDENT_ROLE_NAME ? 'student' : null;
}

export interface ManagedUser {
  publicId: string;
  fullName: string;
  email: string;
  role: ManagedRole;
}

export interface RoleChange {
  role: ManagedRole;
  expectedRole: ManagedRole;
  email?: string;
}
