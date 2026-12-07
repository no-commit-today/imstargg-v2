"use client";

import { useId } from "react";
import InfoPopover from "@/components/primitives/InfoPopover";
import ItemSlot from "@/components/primitives/ItemSlot";
import type { BrawlerInfo } from "@/domains/brawler/info";
import type { BrawlerDisplayItem } from "@/domains/statistics/itemOwnership";
import type { BrawlerItems } from "@/domains/brawler/model";
import { cn } from "@/lib/cn";
import type { ItemKind } from "@/domains/brawler/itemPlaceholder";
import { BrawlerItemInfo, itemInfo } from "./BrawlerItemInfo";

const CARD = "flex min-h-24 items-center gap-3 rounded-lg border bg-card p-3";
// 전역 button 규칙이 버튼의 배경·테두리·여백을 지우므로 카드의 상자는 버튼 안에 그린다
const CARD_BUTTON =
  "block h-full w-full rounded-lg text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** 버튼 안에는 구문 콘텐츠만 두므로, 창이 있는 카드는 같은 상자를 span 으로 그린다. */
type Block = "div" | "span";

function toOwnershipPercent(rate: number) {
  if (!Number.isFinite(rate)) return 0;
  return Math.min(100, Math.max(0, Math.round(rate * 100)));
}

function OwnershipBar({ rate, block: Block }: { rate: number; block: Block }) {
  const pct = toOwnershipPercent(rate);

  return (
    <Block className="flex items-center gap-2">
      <Block className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
        <Block className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </Block>
      <span className="w-10 text-right text-xs font-bold tabular-nums">{pct}%</span>
    </Block>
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
  const ownershipId = useId();
  const content = itemInfo(info, item, items);

  if (info === null || content === null) {
    return <CardBox item={item} block="div" showTitle />;
  }

  return (
    <InfoPopover
      label={item.name}
      describedBy={ownershipId}
      triggerClassName={CARD_BUTTON}
      trigger={<CardBox item={item} block="span" showTitle={false} ownershipId={ownershipId} />}
    >
      <BrawlerItemInfo itemInfo={content} level={info.level} />
    </InfoPopover>
  );
}

function CardBox({
  item,
  block: Block,
  showTitle,
  ownershipId,
}: {
  item: BrawlerDisplayItem;
  block: Block;
  showTitle: boolean;
  ownershipId?: string;
}) {
  const kind: ItemKind = item.kind;

  return (
    <Block className={cn(CARD, Block === "span" && "h-full")}>
      <Block className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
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
      </Block>
      <Block className="flex min-w-0 flex-1 flex-col gap-2">
        <Block className="block min-w-0 truncate text-sm font-bold">{item.name}</Block>
        {item.ownership ? (
          <Block id={ownershipId} className="flex flex-col gap-1">
            <OwnershipBar rate={item.ownership.rate} block={Block} />
            <Block className="block text-xs text-muted-foreground tabular-nums">
              {item.ownership.ownerCount.toLocaleString()} /{" "}
              {item.ownership.totalCount.toLocaleString()}
            </Block>
          </Block>
        ) : (
          <Block id={ownershipId} className="block text-sm font-bold text-muted-foreground">
            데이터 없음
          </Block>
        )}
      </Block>
    </Block>
  );
}
