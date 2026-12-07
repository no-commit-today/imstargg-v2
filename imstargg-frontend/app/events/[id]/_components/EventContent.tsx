"use client";

import type { BattleEvent } from "@/domains/event/model";
import { useEvent } from "@/domains/event/queries";
import { EventHero } from "./EventHero";

export function EventContent({ initialEvent }: { initialEvent: BattleEvent }) {
  const { data: event = initialEvent } = useEvent(initialEvent.id, {
    initialData: initialEvent,
  });
  return (
    <section className="py-6 space-y-5">
      <EventHero event={event} />
    </section>
  );
}
