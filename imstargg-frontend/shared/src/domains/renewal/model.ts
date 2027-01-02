import type { RenewalResponse } from "@/domains/renewal/dto";

export type RenewalType = "player" | "club";

export type RenewalState =
  | { type: "none" }
  | { type: "running"; requestedAt: string }
  | { type: "delayed"; requestedAt: string }
  | { type: "completed"; renewedAt: string | null }
  | { type: "notFound" }
  | { type: "failed" };

/** null 은 404(갱신 기록 없음). 진행 중인데 canRenew 면 멈춘 갱신이라 delayed. */
export function toRenewalState(dto: RenewalResponse | null): RenewalState {
  if (dto === null) return { type: "none" };
  if (dto.progressing) {
    return dto.canRenew
      ? { type: "delayed", requestedAt: dto.requestedAt }
      : { type: "running", requestedAt: dto.requestedAt };
  }
  switch (dto.status) {
    case "COMPLETED":
      return { type: "completed", renewedAt: dto.renewedAt };
    case "NOT_FOUND":
      return { type: "notFound" };
    case "FAILED":
      return { type: "failed" };
    default:
      return { type: "none" };
  }
}

export function isRenewalActive(state: RenewalState): boolean {
  return state.type === "running" || state.type === "delayed";
}
