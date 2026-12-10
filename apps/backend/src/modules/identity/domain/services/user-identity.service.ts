/*
 * Resolves an authenticated Google identity into an AgendaLab user.
 * Registers new users, validates existing accounts and updates
 * the last successful login timestamp.
 */

import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';

import { randomUUID } from 'node:crypto';

import type { User } from '../entities/user.entity';

import {
  UsersRepository,
} from '../repositories/users.repository';

import { RolesRepository } from '../repositories/roles.repository';

// Default role assigned to newly registered users.
export const STUDENT_ROLE_NAME = 'Estudiante';
export const INSTRUCTOR_ROLE_NAME = 'Docente/Monitor';

export type InstitutionalActor = { userId: string; role: string };

export function isLaboratoryAdmin(role: string) {
  return role === 'Administrador del laboratorio' || role === 'laboratory_admin';
}

export type GoogleIdentity = {
  sub: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  photoUrl: string | null;
};

@Injectable()
export class UserIdentityService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly rolesRepository: RolesRepository,
  ) {}

  async resolveUser(identity: GoogleIdentity): Promise<{ user: User; isNewUser: boolean }> {
    // Normalize the email before performing database operations.
    const email = identity.email.trim().toLowerCase();

    // Only verified institutional accounts are allowed.
    if (!identity.emailVerified || !email.endsWith('@unal.edu.co')) {
      throw new UnauthorizedException(
        'A verified institutional email is required.',
      );
    }

    // Google sub is the stable identifier of the Google account.
    let user = await this.usersRepository.findByGoogleSub(identity.sub);
    let isNewUser = false;

    if (!user) {
      // Prevent linking an existing email to a different Google identity.
      const existingUser = await this.usersRepository.findByEmail(email);

      if (existingUser) {
        throw new ConflictException(
          'Email is already associated with another Google identity.',
        );
      }

      // Retrieve the default role without relying on a hardcoded ID.
      const defaultRole = await this.rolesRepository.findByName(
        STUDENT_ROLE_NAME,
      );

      if (!defaultRole) {
        throw new InternalServerErrorException(
          'Default user role is not configured.',
        );
      }

      // Register the user with a new public UUID.
      user = await this.usersRepository.create({
        publicId: randomUUID(),
        fullName: identity.fullName,
        email,
        googleSub: identity.sub,
        photoUrl: identity.photoUrl,
        roleId: defaultRole.id,
      });

      isNewUser = Boolean(user);

      // Another request may have registered the user concurrently.
        if (!user) {
        // Recover the user using their stable Google identifier.
        user = await this.usersRepository.findByGoogleSub(identity.sub);

        // If no matching Google identity exists, the conflict
        // may belong to a different account with the same email.
        if (!user) {
            throw new ConflictException(
            'Unable to register user due to an identity conflict.',
            );
        }
        }
    }

    if (!user) { // Only possible if there is a race condition and another request created the user concurrently.
      throw new InternalServerErrorException(
        'Unable to resolve the authenticated user.',
      );
    } else {
        // Inactive accounts cannot access the application.
        if (!user.is_active) {
            throw new UnauthorizedException('User account is inactive.');
        }
    }

    // Record the successful authentication.
    await this.usersRepository.updateLastLogin(user.id);

    return { user, isNewUser };
  }

  // Retrieves the authenticated user's current profile.
  async getUserById(userId: string): Promise<User> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new UnauthorizedException(
        'El usuario no existe o su cuenta está desactivada.',
      );
    }

    return user;
  }
}
