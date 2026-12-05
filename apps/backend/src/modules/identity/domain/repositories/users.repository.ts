/*
 * Defines the contract for the operations that a use-cases can ask and user persistence operations.
 * Keeps services and use cases independent of database implementations.
 */

import type { User } from '../entities/user.entity';

// Contains the fields needed to create a user
export type CreateUser = {
  publicId: string;
  fullName: string;
  email: string;
  googleSub: string;
  photoUrl: string | null;
  roleId: string;
};

// Abstract repository for user data operations
export abstract class UsersRepository {
  /*
   We use string to bigint identifiers because the pg driver returns them as strings.
  */
  // Validate if the user already exists in the database (Find by their Google sub)
  abstract findByGoogleSub(googleSub: string): Promise<User | null>;

  // Detect if the eamil is already registered to another identity in the database
  abstract findByEmail(email: string): Promise<User | null>;

  // Register the user when they log in for the first time, or update their information if they already exist
  // Returns null if a user with the same email or Google sub
  // already exists.
  abstract create(user: CreateUser): Promise<User | null>;

  // Finds a user by their internal database identifier.
  abstract findById(userId: string): Promise<User | null>;

  // Update the last login timestamp for the user
  abstract updateLastLogin(userId: string): Promise<void>;
}