"use client";

import Link from "next/link";
import type { PlayerBrawler } from "@/domain/player/types";
import { Card } from "@/components/ui/card";
import { BrawlerAvatar } from "@/components/primitives/BrawlerAvatar";
import BrawlerTrophy from "@/components/primitives/BrawlerTrophy";
import PowerLevel from "@/components/primitives/PowerLevel";
import PrestigeBadge from "@/components/primitives/PrestigeBadge";
import { routes } from "@/config/routes";
import { PlayerBrawlerOwnership } from "./PlayerBrawlerOwnership";

export function PlayerBrawlerCard({ pb }: { pb: PlayerBrawler }) {
  const avatar = (
    <BrawlerAvatar
      name={pb.brawler?.name ?? "?"}
      imageUrl={pb.brawler?.portraitImageUrl ?? null}
      rarity={pb.brawler?.rarity ?? null}
      size={80}
      showFrame
    />
  );

  return (
    <Card className="flex flex-col gap-2 p-3 text-sm">
      <div className="flex flex-col items-center gap-1 text-center">
        {pb.brawler ? (
          <Link href={routes.brawler(pb.brawler.id)} aria-label={`${pb.brawler.name} 상세`}>
            {avatar}
          </Link>
        ) : (
          avatar
        )}
        <p className="font-medium">{pb.brawler?.name ?? "Unknown"}</p>
        <div className="flex items-center justify-center gap-2">
          <PrestigeBadge
            prestigeLevel={pb.prestigeLevel}
            trophies={pb.trophies}
            imageUrl={pb.prestigeBadgeImageUrl}
            size={44}
          />
          <div className="flex flex-col items-start gap-1">
            <PowerLevel level={pb.power} size={20} />
            <BrawlerTrophy value={pb.trophies} size={14} />
          </div>
        </div>
      </div>
      <hr className="border-muted" />
      <PlayerBrawlerOwnership pb={pb} />
    </Card>
  );
}
