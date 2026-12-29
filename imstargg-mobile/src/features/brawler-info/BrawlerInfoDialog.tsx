import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, type RefObject } from "react";
import { View, type HostInstance, type ScrollViewInstance } from "react-native";
import { toBrawlerInfo } from "@/domains/brawler/info";
import type { Brawler, BrawlerItems } from "@/domains/brawler/model";
import { brawlerQueries } from "@/domains/brawler/queries";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Dialog } from "~/ds/Dialog";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { useRetry } from "~/platform/useRetry";
import { InfoBody } from "./InfoBody";

type Props = {
  brawler: Brawler;
  /** 아이템의 이름과 그림. 여는 화면이 이미 가지고 있다. */
  items: BrawlerItems;
  /** 가젯 · 버피 부분에서 연다. */
  atItems?: boolean;
  onClose: () => void;
  /** 연 버튼. 닫히면 읽기 초점이 돌아간다. */
  opener: RefObject<HostInstance | null>;
};

/** 브롤러의 설명과 수치를 담은 창. 그리는 동안 열려 있다. */
export function BrawlerInfoDialog({ brawler, items, atItems = false, onClose, opener }: Props) {
  const scroller = useRef<ScrollViewInstance>(null);
  const query = useQuery(brawlerQueries.info(brawler.id));
  const { offline, failed } = useRetry(query);
  // 모르는 판의 문서는 null 이다
  const info = useMemo(() => (query.data === undefined ? undefined : toBrawlerInfo(query.data)), [query.data]);
  const problem = offline ? "인터넷에 연결되지 않았어요" : failed || info === null ? "정보를 불러오지 못했어요" : null;
  // 본문이 커지기 전에 부르면 밀리지 않으므로 자리를 안 뒤에 부른다
  const scrollToItems = (y: number) => scroller.current?.scrollTo({ y, animated: false });
  return (
    <Dialog
      title={brawler.name}
      leading={<BrawlerAvatar decorative name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} />}
      // 못 받으면 줄을 두지 않아 이름이 초상의 가운데에 선다
      caption={problem ? undefined : info ? `Lv.${info.level}` : null}
      tall={!problem}
      scroller={scroller}
      onClose={onClose}
      opener={opener}
    >
      {problem ? (
        <Text type="body-compact" color="ink-2">{problem}</Text>
      ) : info ? (
        <InfoBody info={info} items={items} onItemsLayout={atItems ? scrollToItems : undefined} />
      ) : (
        <WaitingBody />
      )}
    </Dialog>
  );
}

function WaitingBody() {
  const scale = useFontScale();
  return (
    <View aria-busy style={{ gap: space[4] * scale, paddingVertical: space[2] * scale }}>
      <Skeleton />
      <Skeleton />
      <Skeleton width="60%" />
    </View>
  );
}
