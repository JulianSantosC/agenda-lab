/*
 * Represents a user within the identity domain.
 * Bigint identifiers are represented as strings.
 */
export type User = {
  id: string;
  public_id: string;
  full_name: string;
  email: string;
  google_sub: string;
  last_login: Date | null;
  photo_url: string | null;
  is_active: boolean;
  role_id: string;
};
