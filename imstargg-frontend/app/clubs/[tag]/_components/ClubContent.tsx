"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useClub } from "@/domains/club/queries";
import { queryKeys } from "@/domains/queryKeys";
import type { Club } from "@/domains/club/model";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { sortMembers } from "@/domains/club/members";
import { ClubHeader } from "./ClubHeader";
import { ClubMembers } from "./ClubMembers";
import { ClubTrophyDistribution } from "./ClubTrophyDistribution";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";

type Props = {
  tag: string;
  initialClub: Club;
  initialRenewal: RenewalResponse | null;
};

export function ClubContent({ tag, initialClub, initialRenewal }: Props) {
  const qc = useQueryClient();

  useEffect(() => {
    if (initialRenewal) {
      qc.setQueryData(queryKeys.club.renewal(tag), initialRenewal);
    }
  }, [tag, initialRenewal, qc]);

  const { data: club } = useClub(tag, { initialData: initialClub });
  if (!club) return null;

  const sorted = sortMembers(club.members);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 space-y-6">
      <ClubHeader club={club} tag={tag} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <ClubTrophyDistribution members={club.members} className="lg:order-2" />
        <ClubMembers members={sorted} className="lg:order-1" />
      </div>
      <AdUnit slot={AD_SLOTS.clubDetail} />
    </main>
  );
}
