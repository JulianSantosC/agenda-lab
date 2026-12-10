// Represents a session stored in the database
export type Session = {
  id: string;
  user_id: string;
  token_hash: string;
  last_activity_at: Date;
  expires_at: Date;
  created_at: Date;
  revoked_at: Date | null;
};
