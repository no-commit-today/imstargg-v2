import { apiFetch, type FetchOpts } from "@/lib/http/client";
import { isNotFound } from "@/lib/http/errors";
import { toUrlPath } from "@/lib/tag";
import type { RenewalResponse } from "@/domains/renewal/dto";
import type { RenewalKind } from "@/domains/renewal/model";

function renewalPath(kind: RenewalKind, tag: string): string {
  return `/v1/${kind === "player" ? "players" : "clubs"}/${toUrlPath(tag)}/renewal`;
}

export const renewalApi = {
  /** 갱신 기록이 없으면(404) null */
  get: async (kind: RenewalKind, tag: string, opts?: FetchOpts): Promise<RenewalResponse | null> => {
    try {
      return await apiFetch<RenewalResponse>(renewalPath(kind, tag), opts);
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  },

  renew: (kind: RenewalKind, tag: string) =>
    apiFetch<RenewalResponse>(renewalPath(kind, tag), { method: "POST" }),
};
