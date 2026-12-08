/*
 * Represents an in-platform notification (HU-31).
 * Bigint identifiers are represented as strings.
 * Notifications live in each laboratory schema, so laboratory_id
 * tells which laboratory a notification belongs to.
 */
export type Notification = {
  id: string;
  laboratory_id: string;
  user_id: string;
  message: string;
  is_read: boolean;
  is_group: boolean;
  request_id: string | null;
  reservation_id: string | null;
  created_at: Date;
  updated_at: Date;
};
