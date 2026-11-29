"use client";

import InfoPopover from "@/components/primitives/InfoPopover";
import ItemSlot from "@/components/primitives/ItemSlot";
import type { BrawlerInfo } from "@/domain/brawler/info";
import type { BrawlerDisplayItem } from "@/domain/brawler/itemOwnership";
import type { BrawlerItems } from "@/domain/brawler/types";
import { cn } from "@/lib/cn";
import type { ItemKind } from "@/lib/itemPlaceholder";
import { BrawlerItemInfo, itemInfo } from "./BrawlerItemInfo";

const CARD = "flex min-h-24 items-center gap-3 rounded-lg border bg-card p-3";

function toOwnershipPercent(rate: number) {
  if (!Number.isFinite(rate)) return 0;
  return Math.min(100, Math.max(0, Math.round(rate * 100)));
}

function OwnershipBar({ rate }: { rate: number }) {
  const pct = toOwnershipPercent(rate);

  return (
    <div className="flex items-center gap-2">
      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right text-xs font-bold tabular-nums">{pct}%</span>
    </div>
  );
}

export function BrawlerItemCard({
  item,
  info,
  items,
}: {
  item: BrawlerDisplayItem;
  info: BrawlerInfo | null;
  items: BrawlerItems;
}) {
  const content = itemInfo(info, item, items);

  if (info === null || content === null) {
    return (
      <div className={CARD}>
        <CardBody item={item} showTitle />
      </div>
    );
  }

  return (
    <InfoPopover
      label={item.name}
      triggerClassName={cn(CARD, "w-full text-left")}
      trigger={<CardBody item={item} showTitle={false} />}
    >
      <BrawlerItemInfo itemInfo={content} level={info.level} />
    </InfoPopover>
  );
}

function CardBody({ item, showTitle }: { item: BrawlerDisplayItem; showTitle: boolean }) {
  const kind: ItemKind = item.kind;

  return (
    <>
      <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
        <ItemSlot
          kind={kind}
          imageUrl={item.imageUrl}
          owned
          gearRarity={item.gearRarity}
          size={48}
          name={item.name}
          ariaLabel={item.name}
          showTitle={showTitle}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-w-0 truncate text-sm font-bold">{item.name}</div>
        {item.ownership ? (
          <div className="flex flex-col gap-1">
            <OwnershipBar rate={item.ownership.rate} />
            <div className="text-xs text-muted-foreground tabular-nums">
              {item.ownership.ownerCount.toLocaleString()} /{" "}
              {item.ownership.totalCount.toLocaleString()}
            </div>
          </div>
        ) : (
          <div className="text-sm font-bold text-muted-foreground">데이터 없음</div>
        )}
      </div>
    </>
  );
}
