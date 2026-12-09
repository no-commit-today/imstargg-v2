"use client";

import { useId, type ReactNode } from "react";
import { ChevronRight, Shield, User } from "lucide-react";
import {
  BrawlerAvatar,
  Button,
  DataTable,
  GameImage,
  Highlight,
  NameCell,
  StateView,
  TableNoValue,
  TableRole,
  TableRow,
  TierBadge,
  modeAttr,
} from "@/ds/components";
import type { BrawlerSearchRow } from "@/features/search/runSearch";
import type { BattleEvent } from "@/domains/event/model";
import type { RecentInput } from "@/features/search/recents";
import { recentOf } from "@/features/search/recents";
import { routes } from "@/lib/routes";
import { brawlerSearchRow, eventSearchRow } from "../_lib/searchRows";

/** 묶음 이름과 실패 문구의 목적어(드롭다운 SearchPanel 과 같은 문구). */
export const GROUP_LABEL = { brawlers: "브롤러", events: "이벤트", players: "플레이어", clubs: "클럽" } as const;
const GROUP_OBJECT = { brawlers: "브롤러를", events: "이벤트를", players: "플레이어를", clubs: "클럽을" } as const;
export type GroupKey = keyof typeof GROUP_LABEL;

/** 실패 문구(묶음 전체 실패 · 더 보기 실패 모두): '플레이어를 불러오지 못했어요'. */
export const failedText = (key: GroupKey) => `${GROUP_OBJECT[key]} 불러오지 못했어요`;

/**
 * 묶음 카드(보드 SearchDesktop · SearchMobile): `section.isg-card[aria-labelledby] > header.isg-card__head > h2.isg-card__title`,
 * 표는 같은 제목을 이름으로 쓴다(`aria-labelledby`). 카드 안 몸통 감싸개는 두지 않는다(보드).
 */
export function GroupCard({ group, children }: { group: GroupKey; children: (titleId: string) => ReactNode }) {
  const titleId = useId();
  return (
    <section className="isg-card" aria-labelledby={titleId}>
      <header className="isg-card__head">
        <h2 id={titleId} className="isg-card__title">
          {GROUP_LABEL[group]}
        </h2>
      </header>
      {children(titleId)}
    </section>
  );
}

/** 서버에서 그 묶음만 실패: 그 카드 안에만 오류 문구 + [다시 시도](쪽을 다시 받는다). DS StateView 오류 줄에 문구만 덮는다. */
export function GroupError({ group, onRetry, retrying }: { group: GroupKey; onRetry: () => void; retrying?: boolean }) {
  return (
    <StateView
      kind="season-stats-error"
      title={failedText(group)}
      actions={
        <Button variant="secondary" busy={retrying} onClick={onRetry}>
          다시 시도
        </Button>
      }
    />
  );
}

/** 브롤러 묶음(받은 전체): 이름(초상 · 역할 아이콘) · 티어 · 승률. 통계가 없거나 표본 부족이면 그 칸만 '–'. */
export function BrawlerTable({
  titleId,
  rows,
  query,
  onPick,
}: {
  titleId: string;
  rows: readonly BrawlerSearchRow[];
  query: string;
  onPick: (recent: RecentInput) => void;
}) {
  return (
    <DataTable aria-labelledby={titleId}>
      <thead>
        <tr>
          <th scope="col">이름</th>
          <th className="isg-col-tier" scope="col">
            티어
          </th>
          <th className="isg-col-num isg-num" scope="col">
            승률
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const v = brawlerSearchRow(row);
          return (
            <TableRow key={v.key}>
              <NameCell
                href={v.href}
                name={v.name}
                prefetch={false}
                onLinkClick={() => onPick(recentOf.brawler(row.brawler))}
                avatar={<BrawlerAvatar name={v.name} rarity={v.rarity} imageUrl={v.portraitUrl} decorative />}
                title={<Highlight text={v.name} query={query} />}
                sub={<TableRole name={v.roleName} src={v.roleIconUrl} />}
              />
              <td className="isg-col-tier">{v.tier ? <TierBadge tier={v.tier} /> : <TableNoValue />}</td>
              <td className="isg-num">{v.winRate ? <span className="isg-table__strong">{v.winRate}</span> : <TableNoValue />}</td>
            </TableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}

/** 이벤트 묶음(받은 전체, 보드에 없어 조사 4.6 의 'ModeLabel 작은 칸 행'): 모드 칸 · 맵 이름 · 작은 줄 모드 이름. */
export function EventTable({
  titleId,
  events,
  query,
  onPick,
}: {
  titleId: string;
  events: readonly BattleEvent[];
  query: string;
  onPick: (recent: RecentInput) => void;
}) {
  return (
    <DataTable aria-labelledby={titleId}>
      <thead>
        <tr>
          <th scope="col">이름</th>
        </tr>
      </thead>
      <tbody>
        {events.map((e) => {
          const v = eventSearchRow(e);
          return (
            <TableRow key={v.key}>
              <NameCell
                href={v.href}
                name={v.name}
                prefetch={false}
                onLinkClick={() => onPick(recentOf.event(e))}
                avatar={
                  <span className="isg-mode isg-mode--tile" {...modeAttr(v.modeKey)} aria-hidden="true">
                    <span className="isg-mode__tile">
                      <GameImage src={v.modeIconUrl} alt="" />
                    </span>
                  </span>
                }
                title={<Highlight text={v.name} query={query} />}
                sub={v.modeName}
              />
            </TableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}

/**
 * 아직 모으지 않은 태그 줄(보드 state tag): 얼굴 칸 `user`(플레이어) · `shield`(클럽) + 태그 + 끝 '불러오기 ›'.
 * 행 전체가 그 종류의 상세(거기서 없음 화면 · 불러오기)로 간다. 최근 검색에는 더하지 않는다(아직 이름이 없다).
 */
export function LoadTable({ titleId, kind, tag }: { titleId: string; kind: "player" | "club"; tag: string }) {
  const Icon = kind === "player" ? User : Shield;
  return (
    <DataTable aria-labelledby={titleId}>
      <thead>
        <tr>
          <th scope="col">이름</th>
          <th className="isg-col-count" scope="col">
            <span className="isg-sr">불러오기</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <TableRow>
          <NameCell
            href={kind === "player" ? routes.player(tag) : routes.club(tag)}
            name={`${tag} ${kind === "player" ? "플레이어" : "클럽"} 불러오기`}
            title={tag}
            prefetch={false}
            avatar={
              <span className="isg-avatar isg-avatar--neutral" aria-hidden="true">
                <Icon className="isg-icon" aria-hidden="true" />
              </span>
            }
          />
          <td className="text-right whitespace-nowrap text-ink-2">
            불러오기
            <ChevronRight className="isg-icon isg-icon--sm align-middle" aria-hidden="true" />
          </td>
        </TableRow>
      </tbody>
    </DataTable>
  );
}
