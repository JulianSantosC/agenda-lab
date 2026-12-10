export interface ActivityRestrictions {
  minBookingNoticeMinutes: number;
  maxBookingNoticeMinutes: number;
  cancellationNoticeMinutes: number;
  rescheduleNoticeMinutes: number;
  maxUsesPerSlot: number | null;
}

export type ActivityType = "normal" | "training";

export interface ActivitySettings {
  type: ActivityType;
  trainingForActivityId: string | null;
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

export type ActivityUpdate = Omit<ActivitySettings, "type" | "trainingForActivityId"> &
  Partial<Pick<ActivitySettings, "type" | "trainingForActivityId"> & ActivityRestrictions>;

export interface ManagedActivity extends Omit<ActivitySettings, "description">, ActivityRestrictions {
  cancelledAt: Date | null;
  ruleVersion: string;
  id: string;
  description: string | null;
  revision: number;
}
