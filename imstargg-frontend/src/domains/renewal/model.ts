import type { RenewalResponse } from "@/domains/renewal/dto";

export type RenewalKind = "player" | "club";

export type RenewalState =
  | { kind: "none" }
  | { kind: "running"; requestedAt: string }
  | { kind: "delayed"; requestedAt: string }
  | { kind: "completed"; renewedAt: string | null }
  | { kind: "notFound" }
  | { kind: "failed" };

/** null 은 404(갱신 기록 없음). 진행 중인데 canRenew 면 멈춘 갱신이라 delayed. */
export function toRenewalState(dto: RenewalResponse | null): RenewalState {
  if (dto === null) return { kind: "none" };
  if (dto.progressing) {
    return dto.canRenew
      ? { kind: "delayed", requestedAt: dto.requestedAt }
      : { kind: "running", requestedAt: dto.requestedAt };
  }
  switch (dto.status) {
    case "COMPLETED":
      return { kind: "completed", renewedAt: dto.renewedAt };
    case "NOT_FOUND":
      return { kind: "notFound" };
    case "FAILED":
      return { kind: "failed" };
    default:
      return { kind: "none" };
  }
}

export function isRenewalActive(state: RenewalState): boolean {
  return state.kind === "running" || state.kind === "delayed";
}
