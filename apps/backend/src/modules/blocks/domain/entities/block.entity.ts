/*
 * A maintenance block (HU-40): no reservation can be made in the range.
 * It lives in each laboratory schema. Bigint identifiers are represented as strings.
 */
export type Block = {
  id: string;
  // Null means the block applies to the whole laboratory.
  activityId: string | null;
  activityName: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string;
};

// A future reservation that holds a slot inside the range of a block.
export type AffectedReservation = {
  id: string;
  ownerId: string;
  revision: number;
  status: string;
  reference: string | null;
  activityName: string;
  responsibleName: string;
  attendees: number | null;
  startsAt: Date;
  endsAt: Date;
};
