"use client";

import type { BattleEvent, RotationEvent } from "@/domain/event/types";
import { useRotationEvents } from "@/hooks/queries/useRotationEvents";
import { useRankedEvents } from "@/hooks/queries/useRankedEvents";
import { EventSearch } from "./EventSearch";
import { RotationSection } from "./RotationSection";
import { RankedEventSection } from "./RankedEventSection";

interface Props {
  initialRotation: RotationEvent[];
  initialRanked: BattleEvent[];
}

export default function EventsListPage({
  initialRotation,
  initialRanked,
}: Props) {
  const { data: rotation = initialRotation } = useRotationEvents({
    initialData: initialRotation,
  });
  const { data: ranked = initialRanked } = useRankedEvents({
    initialData: initialRanked,
  });

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 space-y-6">
      <header className="space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A90A0]">
          EVENTS
        </div>
        <h1 className="font-display text-3xl tracking-[0.02em]">이벤트 로테이션</h1>
        <p className="text-sm text-[#5C6271]">
          현재 진행 중인 모드와 경쟁전 맵을 확인하세요.
        </p>
      </header>

      <EventSearch>
        <div className="space-y-8">
          <RotationSection rotation={rotation} />
          <RankedEventSection events={ranked} />
        </div>
      </EventSearch>
    </main>
  );
}
