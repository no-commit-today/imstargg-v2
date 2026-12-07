export type RenewalStatus =
  | "REQUESTED" | "PENDING" | "EXECUTING"
  | "COMPLETED" | "NOT_FOUND" | "FAILED";

export interface RenewalResponse {
  tag: string;
  status: RenewalStatus;
  progressing: boolean;
  canRenew: boolean;
  requestedAt: string;
  executedAt: string | null;
  completedAt: string | null;
  renewedAt: string | null;
}
