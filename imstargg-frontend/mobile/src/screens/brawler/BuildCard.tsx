import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import type { Brawler, BrawlerItems } from "@/domains/brawler/model";
import { toBuildSections, type BrawlerDisplayItem, type BuildSection } from "@/domains/statistics/itemOwnership";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { ItemOwnership } from "@/domains/statistics/model";
import { statsQueries } from "@/domains/statistics/queries";
import { BRAWLER_TROPHY_RANGES, TROPHY_RANGE_LABELS, type BrawlerTrophyRange } from "@/domains/statistics/ranges";
import { formatPercent } from "@/lib/format";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { GameImage } from "~/ds/GameImage";
import { MetricDescription } from "~/ds/MetricDescription";
import { Select } from "~/ds/Select";
import { Skeleton } from "~/ds/Skeleton";
import { StateView } from "~/ds/StateView";
import { useColors } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { radius, sizes, space } from "~/ds/tokens";
import { BrawlerInfoDialog } from "~/features/brawler-info/BrawlerInfoDialog";
import { useRetry, type Retry } from "~/platform/useRetry";
import { CardFailure } from "./CardFailure";

/** 펼치기 전에 보이는 기어. */
const GEARS = 3;
/** 거르기 줄의 '트로피 1,000+' 와 갈리게 '브롤러' 를 붙인다. */
const RANGES = BRAWLER_TROPHY_RANGES.map((value) => ({ value, label: `브롤러 ${TROPHY_RANGE_LABELS[value]}` }));
/** 보유율을 모르는 동안 묶음과 줄의 수만 셀 때 쓴다. */
const NO_OWNERSHIP: ItemOwnership = { gadgets: [], starPowers: [], hyperCharges: [], gears: [], buffies: [] };

type Props = {
  brawler: Brawler;
  /** 받는 중이거나 받지 못했으면 undefined. */
  items: BrawlerItems | undefined;
  /** 아이템을 받지 못했다. */
  blocked: Retry<unknown> | null;
  /** 정보 문서가 있다. 기어 밖의 줄을 누르면 정보 창이 열린다. */
  hasInfo: boolean;
  /** 이 카드의 보유율만 좁힌다. */
  trophy: BrawlerTrophyRange;
  onTrophyChange: (next: BrawlerTrophyRange) => void;
  titleRef?: Ref<HostInstance>;
};

/** 아이템마다의 보유율. */
export function BuildCard({ brawler, items, blocked, hasInfo, trophy, onTrophyChange, titleRef }: Props): ReactNode {
  const ownership = useRetry(useQuery(statsQueries.itemOwnership(brawler.id, trophy)));
  const { data } = ownership;
  const missed = [blocked, ownership.offline || ownership.failed ? ownership : null].filter((one) => one !== null);
  const sections = useMemo(() => items && toBuildSections(items, data ?? NO_OWNERSHIP), [items, data]);
  const [gearsOpen, setGearsOpen] = useState(false);
  const [hadValues, setHadValues] = useState(false);

  let body: ReactNode;
  let hasValues = false;
  if (missed.length > 0) {
    body = (
      <CardFailure
        offline={missed.some(({ offline }) => offline)}
        retrying={missed.some(({ retrying }) => retrying)}
        // 버튼 하나가 받지 못한 것만 다시 받는다
        retry={() => missed.forEach(({ retry }) => retry())}
      />
    );
  } else if (sections?.length === 0) body = <StateView type="insufficient" message="데이터가 부족해요" />;
  else {
    const isWaiting = !sections || !data;
    // 받는 동안에는 바로 앞에 값이 보였는지를 그대로 둔다
    hasValues = isWaiting ? hadValues : true;
    body = (
      <BuildRows
        sections={sections}
        waiting={isWaiting ? { now: hadValues } : undefined}
        brawler={brawler}
        infoItems={(hasInfo && items) || null}
        gearsOpen={gearsOpen}
        onGearsOpenChange={setGearsOpen}
      />
    );
  }
  if (hadValues !== hasValues) setHadValues(hasValues);
  return <BuildPanel trophy={trophy} onTrophyChange={onTrophyChange} titleRef={titleRef}>{body}</BuildPanel>;
}

type PanelProps = Pick<Props, "trophy" | "onTrophyChange" | "titleRef"> & { children: ReactNode };

/** 제목과 트로피 구간. */
export function BuildPanel({ trophy, onTrophyChange, titleRef, children }: PanelProps): ReactNode {
  const range = (
    <View style={styles.range}>
      <Select label="트로피 구간" value={trophy} options={RANGES} onValueChange={onTrophyChange} />
    </View>
  );
  return <Card flush title="빌드" titleRef={titleRef} action={range}>{children}</Card>;
}

/** 아이템을 모르는 동안의 모양. 버피가 있는 브롤러는 셋에 하나라 넣지 않는다. */
const USUAL = ([["gadgets", "가젯", 2], ["starPowers", "스타파워", 2], ["hyperCharge", "하이퍼차지", 1], ["gears", "기어", 6]] as const).map(
  ([key, title, count]) => ({ key, title, items: Array.from({ length: count }, () => null) }),
);

type RowsProps = {
  /** 아이템을 아직 모르면 undefined. */
  sections: readonly BuildSection[] | undefined;
  /** 값이 올 자리를 비워 둔다. 아이템을 알면 그 수만큼이라 값이 와도 아래가 밀리지 않는다. */
  waiting?: { /** 보이던 값을 다시 받는다. */ now: boolean };
  brawler: Brawler;
  /** 정보 창에 줄 아이템. 문서가 없으면 null 이고 줄이 눌리지 않는다. */
  infoItems: BrawlerItems | null;
  gearsOpen: boolean;
  onGearsOpenChange: (open: boolean) => void;
};

/** 묶음마다의 아이템과 보유율. 기어는 셋까지 보이고 나머지를 편다. 받는 동안에도 같은 부품이라 연 보유율의 뜻이 닫히지 않는다. */
export function BuildRows({ sections, waiting, brawler, infoItems, gearsOpen, onGearsOpenChange }: RowsProps): ReactNode {
  const groups: readonly { key: string; title: string; items: readonly (BrawlerDisplayItem | null)[] }[] = sections ?? USUAL;
  return (
    <View testID={waiting && "waiting-build"} aria-busy={!!waiting} style={styles.groups}>
      {groups.map(({ key, title, items }, i) => {
        const more = key === "gears" ? items.length - GEARS : 0;
        const shown = more > 0 && !gearsOpen ? items.slice(0, GEARS) : items;
        return (
          <View key={key} style={styles.group}>
            <View style={styles.head}>
              <Text type="label" color="ink-2" role="heading">{title}</Text>
              <View style={styles.rate}>
                <Text type="caption" color="ink-3">보유율</Text>
                {i === 0 ? <MetricDescription metric="보유율" text={METRIC_DESCRIPTION.ownershipRate} /> : null}
              </View>
            </View>
            <View>
              {shown.map((item, at) =>
                waiting || !item ? (
                  <WaitingRow key={at} at={at} now={waiting?.now} />
                ) : (
                  <BuildRow key={item.key} item={item} brawler={brawler} infoItems={item.type === "gear" ? null : infoItems} />
                ),
              )}
            </View>
            {more > 0 ? (
              <View style={styles.more}>
                {waiting ? <View style={styles.moreSlot} /> : <Button variant="text" onPress={() => onGearsOpenChange(!gearsOpen)}>{gearsOpen ? "기어 접기" : `기어 ${more}개 더 보기`}</Button>}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const WaitingRow = ({ at, now }: { at: number; now: boolean | undefined }) => (
  <View style={styles.row}>
    <Skeleton shape="avatar" width={28} height={28} now={now} />
    <View style={styles.name}><Skeleton width={96 - 16 * (at % 2)} now={now} /></View>
    <Skeleton width={44} now={now} />
  </View>
);

type RowProps = { item: BrawlerDisplayItem; brawler: Brawler; infoItems: BrawlerItems | null };

function BuildRow({ item: { type, name, imageUrl, ownership }, brawler, infoItems }: RowProps) {
  const opener = useRef<HostInstance>(null);
  // 정보 문서가 없는 것을 창을 연 뒤에 알 수 있다. 연 창은 닫을 때까지 둔다
  const [opened, setOpened] = useState<BrawlerItems | null>(null);
  const shown = infoItems ?? opened;
  const pressedBg = useColors()["surface-hover"];
  const itemName = type === "buffy" ? `${name} 버피` : name;
  const rate = ownership && formatPercent(ownership.rate);
  const label = `${itemName}, 보유율 ${rate ?? "기록 없음"}`;
  const cells = (
    <>
      <GameImage src={imageUrl} style={styles.image} />
      <Text type="data" lines={1} style={styles.name}>{itemName}</Text>
      <Text type="data-strong">{rate ?? "–"}</Text>
    </>
  );
  if (!shown) return <View accessible aria-label={label} style={styles.row}>{cells}</View>;
  return (
    <>
      <Pressable ref={opener} role="button" aria-label={label} onPress={() => setOpened(shown)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: pressedBg }]}>
        {cells}
      </Pressable>
      {opened ? <BrawlerInfoDialog brawler={brawler} items={shown} atItems opener={opener} onClose={() => setOpened(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  range: { justifyContent: "center", height: sizes["control-h"] },
  groups: { gap: space[16], paddingHorizontal: space[16], paddingBottom: space[16] },
  group: { gap: space[4] },
  // 물음표의 누르는 자리가 아래 줄 위로 나간다
  head: { zIndex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[8] },
  rate: { flexDirection: "row", alignItems: "center" },
  // 누르는 면이 글자의 양옆 8 까지 뻗는다
  row: { flexDirection: "row", alignItems: "center", gap: space[8], height: sizes["control-h"] + 2 * space[4], marginHorizontal: -space[8], paddingHorizontal: space[8], borderRadius: radius[8] },
  image: { width: 28, height: 28 },
  name: { flex: 1 },
  // 글자 버튼의 글자가 줄의 왼쪽 끝에 선다
  more: { alignItems: "flex-start", marginLeft: -space[12] },
  moreSlot: { height: sizes["control-h"] },
});
