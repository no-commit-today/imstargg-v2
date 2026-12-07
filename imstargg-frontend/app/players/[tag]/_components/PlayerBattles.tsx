"use client";

import type { BattleResponse } from "@/domains/battle/dto";
import type { SliceResponse } from "@/lib/http/types";
import { BattleList } from "./battle/BattleList";

type Props = {
  tag: string;
  initialBattles?: SliceResponse<BattleResponse>;
  battlesFetchedAt?: number;
};

export function PlayerBattles({ tag, initialBattles, battlesFetchedAt }: Props) {
  return (
    <BattleList
      tag={tag}
      initialBattles={initialBattles}
      battlesFetchedAt={battlesFetchedAt}
    />
  );
}
