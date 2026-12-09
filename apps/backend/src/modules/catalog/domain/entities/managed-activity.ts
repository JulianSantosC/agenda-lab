export interface ActivityRestrictions {
  minBookingNoticeMinutes: number;
  maxBookingNoticeMinutes: number;
  cancellationNoticeMinutes: number;
  rescheduleNoticeMinutes: number;
  maxUsesPerSlot: number | null;
}

export interface ActivitySettings {
  name: string;
  description: string;
  additionalNote: string | null;
  durationMinutes: number;
  minAttendees: number;
  maxAttendees: number;
  providedEquipment: string | null;
  requiredEquipment: string | null;
  guided: boolean;
  requiresTraining: boolean;
  requiresAdminApproval: boolean;
  requiresInstructorEndorsement: boolean;
  instructorId: string | null;
  active: boolean;
}

export type ActivityUpdate = ActivitySettings & Partial<ActivityRestrictions>;

export interface ManagedActivity extends Omit<ActivitySettings, "description">, ActivityRestrictions {
  ruleVersion: string;
  id: string;
  description: string | null;
  revision: number;
}
