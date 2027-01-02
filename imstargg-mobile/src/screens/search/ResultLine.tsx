import { memo, type ReactNode, type Ref } from "react";
import { StyleSheet, View, type HostInstance } from "react-native";
import { roleIconUrl } from "@/domains/brawler/labels";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";
import type { Player } from "@/domains/player/model";
import { SEARCH_GROUP_LABEL, searchGroupFailedText, type SearchGroupKey } from "@/features/search/groupText";
import type { SearchView } from "@/features/search/runSearch";
import { formatNumber, formatPercent } from "@/lib/format";
import { normalizeTag } from "@/lib/tag";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button } from "~/ds/Button";
import { CardHead } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { HighlightText } from "~/ds/HighlightText";
import { Icon } from "~/ds/Icon";
import { ModeTile } from "~/ds/ModeTile";
import { StateView } from "~/ds/StateView";
import { Surface } from "~/ds/Surface";
import { NameCell, NoValue, NumberCell } from "~/ds/table/cells";
import { LAST_RATE_WIDTH, type TableColumn } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { colors, radius, space } from "~/ds/tokens";
import { LoadTile } from "./LoadTile";
import type { PagedGroup, SearchLine } from "./resultLines";
import { brawlerLabel, clubLabel, eventLabel, loadLabel, playerLabel } from "./rowText";

const NAME = { key: "name", title: "이름", width: "fill" } as const;
const BRAWLERS = [NAME, { key: "tier", title: "티어", width: 44, align: "center" }, { key: "winRate", title: "승률", width: LAST_RATE_WIDTH }] as const satisfies readonly TableColumn[];
const EVENTS = [NAME] as const satisfies readonly TableColumn[];
const PLAYERS = [NAME, { key: "trophies", title: "트로피", width: 88 }] as const satisfies readonly TableColumn[];
// 클럽의 트로피는 일곱 자리다
const CLUBS = [NAME, { key: "trophies", title: "트로피", width: { base: 88, text: 71, gap: 16 } }] as const satisfies readonly TableColumn[];
const LOAD = [NAME, { key: "load", title: "", width: 88 }] as const satisfies readonly TableColumn[];
const COLUMNS: Record<SearchGroupKey, readonly TableColumn[]> = { brawlers: BRAWLERS, events: EVENTS, players: PLAYERS, clubs: CLUBS };

type Props = {
  line: SearchLine;
  view: SearchView;
  /** 실패한 묶음을 다시 받는 중이다. */
  retrying: boolean;
  onRetry: () => void;
  onPick: (line: SearchLine) => void;
  /** 더 보기와 그 다시 시도. 그 줄에만 준다. */
  onMore?: (group: PagedGroup) => void;
  /** 읽기 초점이 갈 것. 플레이어와 클럽은 줄, 더 보기는 버튼이다. */
  ref?: Ref<HostInstance>;
};

const isSame = <T extends object>(a: T, b: T) => {
  const keys = Object.keys({ ...a, ...b }) as (keyof T)[];
  return keys.every((key) => Object.is(a[key], b[key]));
};
/** 줄의 목록은 한 줄만 달라도 새로 만들어진다. 담은 것이 그대로면 같은 줄로 본다. */
const isSameLine = ({ line, ...rest }: Props, { line: nextLine, ...nextRest }: Props) => isSame(line, nextLine) && isSame(rest, nextRest);

/** 결과의 한 줄. 카드로 감싸지 않으므로 줄마다 흰 면을 칠한다. */
export const ResultLine = memo(function ResultLine({ line, view, retrying, onRetry, onPick, onMore, ref }: Props): ReactNode {
  const { last } = line;
  // 이름으로 찾으면 이름이, 태그로 찾으면 태그가 굵다
  const [byName, byTag] = view.tag === null ? [view.query, ""] : ["", view.tag];
  const nameOf = (name: string) => <HighlightText type="body-compact-strong" text={name} query={byName} />;
  const onPress = () => onPick(line);

  switch (line.type) {
    case "head":
      return (
        <Surface name="card">
          <View style={[styles.face, styles.top, !line.first && styles.next]}>
            <CardHead title={SEARCH_GROUP_LABEL[line.group]} />
            {line.table ? <TableHead columns={line.table === "load" ? LOAD : COLUMNS[line.group]} /> : null}
          </View>
        </Surface>
      );
    case "brawler": {
      const { brawler, tier, winRate } = line.row;
      return (
        <TableRow
          columns={BRAWLERS}
          label={brawlerLabel(line.row)}
          onPress={onPress}
          last={last}
          cells={{
            name: (
              <NameCell
                leading={<BrawlerAvatar decorative name={brawler.name} imageUrl={brawler.portraitImageUrl} rarity={brawlerRarityKey(brawler.rarity)} />}
                name={nameOf(brawler.name)}
                sub={<GameImage src={roleIconUrl(brawler.role)} style={styles.role} />}
              />
            ),
            tier: tier ? <TierBadge tier={tier} /> : <NoValue />,
            winRate: winRate === null ? <NoValue /> : <NumberCell strong>{formatPercent(winRate)}</NumberCell>,
          }}
        />
      );
    }
    case "event": {
      const { mapName, mode } = line.event;
      return (
        <TableRow
          columns={EVENTS}
          label={eventLabel(line.event)}
          onPress={onPress}
          last={last}
          cells={{ name: <NameCell leading={<ModeTile mode={mode?.colorKey ?? null} iconUrl={mode?.iconImageUrl} />} name={nameOf(mapName)} sub={mode?.name} /> }}
        />
      );
    }
    case "player": {
      const { name, iconImageUrl, trophies } = line.player;
      return (
        <TableRow
          ref={ref}
          columns={PLAYERS}
          label={playerLabel(line.player)}
          onPress={onPress}
          last={last}
          cells={{
            name: <NameCell leading={<BrawlerAvatar decorative type="player" name={name} imageUrl={iconImageUrl} />} name={nameOf(name)} sub={<PlayerSub player={line.player} query={byTag} />} />,
            trophies: <NumberCell>{formatNumber(trophies)}</NumberCell>,
          }}
        />
      );
    }
    case "club": {
      const { name, tag, badgeImageUrl, members, trophies } = line.club;
      return (
        <TableRow
          ref={ref}
          columns={CLUBS}
          label={clubLabel(line.club)}
          onPress={onPress}
          last={last}
          cells={{
            name: (
              <NameCell
                leading={<BrawlerAvatar decorative type="club" name={name} imageUrl={badgeImageUrl} />}
                name={nameOf(name)}
                sub={
                  <View style={[styles.row, styles.members]}>
                    <HighlightText type="data" text={normalizeTag(tag)} query={byTag} style={styles.shrink} />
                    <Text type="data" color="ink-3" style={styles.whole}>{`· 멤버 ${members.length}/${CLUB_MAX_MEMBERS}`}</Text>
                  </View>
                }
              />
            ),
            trophies: <NumberCell>{formatNumber(trophies)}</NumberCell>,
          }}
        />
      );
    }
    case "load":
      return (
        <TableRow
          columns={LOAD}
          label={loadLabel(line.target, line.tag)}
          onPress={onPress}
          last={last}
          cells={{
            name: <NameCell leading={<LoadTile type={line.target} />} name={line.tag} />,
            load: (
              <View style={[styles.row, styles.load]}>
                <Text type="body-compact" color="ink-2">불러오기</Text>
                <View style={styles.chevron}><Icon name="chevron-right" size={16} color={colors["ink-2"]} /></View>
              </View>
            ),
          }}
        />
      );
    case "error":
      return (
        <Surface name="card">
          <View style={[styles.face, styles.bottom]}>
            <StateView type="error" message={searchGroupFailedText(line.group)} action={<Button variant="secondary" busy={retrying} onPress={onRetry}>다시 시도</Button>} />
          </View>
        </Surface>
      );
    case "more": {
      const notice = noticeOf(line);
      return (
        <Surface name="card">
          <View style={[styles.face, styles.bottom, styles.more]}>
            {notice ? (
              <View aria-live="polite" collapsable={false}>
                <Text type="caption" color="ink-2" align="center">{notice}</Text>
              </View>
            ) : null}
            <Button ref={ref} variant="secondary" busy={line.state === "busy" || line.state === "retrying"} onPress={() => onMore?.(line.group)}>{notice ? "다시 시도" : "더 보기"}</Button>
          </View>
        </Surface>
      );
    }
  }
}, isSameLine);

/** 다음 쪽을 받지 못한 까닭. 다시 받는 동안에도 둔다. 빼면 버튼이 위로 튄다. */
function noticeOf({ group, state }: Extract<SearchLine, { type: "more" }>): string | null {
  if (state === "offline") return "인터넷에 연결되지 않았어요";
  return state === "failed" || state === "retrying" ? searchGroupFailedText(group) : null;
}

/** 13 크기에서 띄어쓰기의 폭. */
const WORD_GAP = 3.26;

/** 태그 · 랭크 · 클럽. 좁으면 클럽이 먼저, 그다음에 랭크가 준다. */
function PlayerSub({ player: { tag, ranked, club }, query }: { player: Player; query: string }) {
  const scale = useFontScale();
  const rank = ranked?.current.rank;
  const clubName = club?.name ?? "클럽 없음";
  if (!rank) return <HighlightText type="data" text={`${normalizeTag(tag)} · ${clubName}`} query={query} />;
  // 글 끝의 빈칸은 기기마다 폭이 달라 띄어쓰기만큼 벌린다
  const gap = WORD_GAP * scale;
  return (
    <View style={[styles.row, { gap }]}>
      {/* 클럽과 나란히 줄이면 조금만 줄어도 랭크의 끝이 … 가 된다. 한 줄을 다 쓸 때까지 줄지 않게 묶는다 */}
      <View style={[styles.row, styles.tagAndRank, { gap }]}>
        <HighlightText type="data" text={`${normalizeTag(tag)} ·`} query={query} style={styles.whole} />
        <View style={[styles.row, styles.rank, styles.shrink]}>
          <GameImage src={rankedRankImagePath(rank)} style={styles.rankImage} />
          <Text type="data" color="ink-3" lines={1} style={styles.shrink}>{rankedRankLabel(rank)}</Text>
        </View>
      </View>
      <Text type="data" color="ink-3" lines={1} style={styles.shrink}>{`· ${clubName}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { backgroundColor: colors.surface },
  top: { borderTopLeftRadius: radius[16], borderTopRightRadius: radius[16] },
  bottom: { borderBottomLeftRadius: radius[16], borderBottomRightRadius: radius[16] },
  next: { marginTop: space[16] },
  more: { alignItems: "center", gap: space[8], paddingTop: space[4], paddingHorizontal: space[16], paddingBottom: space[12] },
  role: { width: 17, height: 16 },
  row: { flexDirection: "row" },
  tagAndRank: { maxWidth: "100%" },
  rank: { alignItems: "center", gap: space[2] },
  rankImage: { width: 16, height: 16 },
  members: { gap: space[4] },
  shrink: { flexShrink: 1 },
  // 기기의 글자는 저절로 줄지 않는다. 미리보기도 같게 한다
  whole: { flexShrink: 0 },
  load: { alignItems: "center" },
  // 시안의 꺾쇠는 줄의 가운데가 아니라 글자의 가운데에 선다
  chevron: { top: 1 },
});
