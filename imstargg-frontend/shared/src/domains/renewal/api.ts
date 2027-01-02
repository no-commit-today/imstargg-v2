import { apiFetch, type FetchOpts } from "@/lib/http/client";
import { isNotFound } from "@/lib/http/errors";
import { toUrlPath } from "@/lib/tag";
import type { RenewalResponse } from "@/domains/renewal/dto";
import type { RenewalType } from "@/domains/renewal/model";

function renewalPath(type: RenewalType, tag: string): string {
  return `/v1/${type === "player" ? "players" : "clubs"}/${toUrlPath(tag)}/renewal`;
}

export const renewalApi = {
  /** 갱신 기록이 없으면(404) null */
  get: async (type: RenewalType, tag: string, opts?: FetchOpts): Promise<RenewalResponse | null> => {
    try {
      return await apiFetch<RenewalResponse>(renewalPath(type, tag), opts);
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  },

  renew: (type: RenewalType, tag: string) =>
    apiFetch<RenewalResponse>(renewalPath(type, tag), { method: "POST" }),
};
