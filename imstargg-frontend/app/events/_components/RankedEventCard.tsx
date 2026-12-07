"use client";

import Image from "next/image";
import Link from "next/link";
import type { BattleEvent } from "@/domains/event/model";
import { getModeStyle } from "./modeStyles";

export function RankedEventCard({ event }: { event: BattleEvent }) {
  const modeName = event.mode?.name ?? "이벤트";
  const initial = modeName.slice(0, 1);
  const modeStyle = getModeStyle(event.mode?.id);

  return (
    <Link href={`/events/${event.id}`} className="ranked-event-card group">
      <div
        className="ranked-event-card-icon-wrap"
        style={{ background: modeStyle.bg, color: modeStyle.fg }}
      >
        {event.mode?.iconImageUrl ? (
          <Image
            src={event.mode.iconImageUrl}
            alt={modeName}
            width={36}
            height={36}
            className="ranked-event-card-icon"
            unoptimized
          />
        ) : (
          <span className="ranked-event-card-icon-fallback">{initial}</span>
        )}
      </div>
      <div className="ranked-event-card-meta">
        <span className="ranked-event-card-mode">{modeName}</span>
        <span className="ranked-event-card-map">{event.mapName}</span>
      </div>
    </Link>
  );
}
