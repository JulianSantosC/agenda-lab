import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ManagedUsersRepository } from '../../persistence/managed-users.repository';
import { managedRole, type ManagedRole, type ManagedUser, type RoleChange } from '../entities/managed-user';
import { isLaboratoryAdmin, type InstitutionalActor } from './user-identity.service';

const institutionalEmail = /^[a-z0-9._%+-]+@unal\.edu\.co$/i;
const normalized = (value: string) => value.trim().toLowerCase();

function profile(account: Omit<ManagedUser, 'role'>, role: ManagedRole): ManagedUser {
  return { publicId: account.publicId, fullName: account.fullName, email: account.email, role };
}

@Injectable()
export class ManagedUsersService {
  constructor(private readonly users: ManagedUsersRepository) {}

  search(labId: string, actor: InstitutionalActor, search: string) {
    this.requireAdmin(actor);
    return this.users.transaction(async (tx) => {
      const { selected, all } = await this.users.laboratories(tx, labId, 'none');
      if (!selected?.administratorIds.includes(actor.userId)) throw new NotFoundException('No encontramos un laboratorio a su cargo.');
      const matching = await this.users.search(tx, search);
      const { assigned } = await this.users.affiliations(tx, all, matching);
      const results = matching.flatMap((account) => {
        const role = managedRole(account.roleName);
        const labs = assigned.get(account.id);
        const exactCandidate = !labs?.size && institutionalEmail.test(search) && normalized(account.email) === normalized(search);
        return role && (labs?.has(selected.id) || exactCandidate) ? [profile(account, role)] : [];
      });
      await this.users.audit(tx, selected, actor.userId);
      return results;
    }, true);
  }

  change(labId: string, actor: InstitutionalActor, publicId: string, change: RoleChange) {
    this.requireAdmin(actor);
    return this.users.transaction(async (tx) => {
      await this.users.lockAccounts(tx, actor.userId, publicId);
      const account = await this.users.account(tx, publicId);
      const previous = account && managedRole(account.roleName);
      // Activity and review writers lock the laboratory before assigning work to an instructor.
      const { selected, all } = await this.users.laboratories(tx, labId, previous === 'instructor' ? 'all' : 'local');
      if (!selected?.administratorIds.includes(actor.userId)) throw new NotFoundException('No encontramos un laboratorio a su cargo.');
      const notFound = () => new NotFoundException('No encontramos una cuenta disponible para gestionar en este laboratorio.');
      if (!account || !previous) throw notFound();

      const { assigned, dependentInstructors } = await this.users.affiliations(tx, all, [account]);
      const labs = assigned.get(account.id);
      const local = labs?.has(selected.id);
      const email = change.email && normalized(change.email);
      if (!local && (labs?.size || !email || !institutionalEmail.test(email) || email !== normalized(account.email))) throw notFound();
      if (previous === change.role) return profile(account, previous);
      if (labs && [...labs].some((id) => id !== selected.id)) {
        throw new ConflictException('La cuenta también está vinculada a otro laboratorio. Coordine el cambio con ese laboratorio.');
      }
      if (previous !== change.expectedRole) {
        throw new ConflictException('El rol cambió desde que hizo la consulta. Vuelva a buscar la cuenta antes de continuar.');
      }
      if (dependentInstructors.has(account.id)) {
        throw new ConflictException('Resuelva los avales vigentes en Solicitudes y cambie el responsable de las actividades activas antes de reasignar el rol.');
      }
      if (previous === 'laboratory_admin' && !selected.administratorIds.some((id) => id !== account.id)) {
        throw new ConflictException('Asigne otro administrador activo al laboratorio antes de cambiar este rol.');
      }
      if (selected.adminId === account.id && change.role !== 'laboratory_admin') {
        const replacement = await this.users.replacement(tx, selected, account.id);
        if (!replacement) throw new ConflictException('Asigne otro administrador activo al laboratorio antes de cambiar este rol.');
        await this.users.replacePrimary(tx, selected.id, replacement);
      }
      if (!await this.users.updateRole(tx, selected, account.id, change.role)) {
        throw new ServiceUnavailableException('El rol seleccionado no está disponible. Inténtelo de nuevo.');
      }
      await this.users.audit(tx, selected, actor.userId, { target: account.id, previous, current: change.role });
      return profile(account, change.role);
    });
  }

  private requireAdmin(actor: InstitutionalActor) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException('Su rol no permite gestionar usuarios del laboratorio.');
  }
}
