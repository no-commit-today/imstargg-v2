import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type HostInstance } from "react-native";
import Svg, { Path } from "react-native-svg";
import { rarityLabel, roleLabel } from "@/domains/brawler/labels";
import type { Brawler, BrawlerItems } from "@/domains/brawler/model";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { IconButton } from "~/ds/Button";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { GameText } from "~/ds/GameText";
import { CONTENT_MAX } from "~/ds/Gutter";
import { Skeleton } from "~/ds/Skeleton";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, radius, rarityColors, sizes, space, textStyles } from "~/ds/tokens";
import { UltraWave } from "~/ds/UltraWave";
import { BrawlerInfoDialog } from "~/features/brawler-info/BrawlerInfoDialog";

const HEIGHT = 96;
/** 초상 창의 폭. 그림의 비율 그대로라 초상이 다 보인다. */
const ART = (HEIGHT * 1000) / 617;
/** 비스듬한 끝이 위에서 아래로 가며 들어오는 폭. */
const CUT = 30;
/** 이름과 역할이 시작하는 자리. */
const WORDS = ART + CUT + space[4];
const BUTTON = sizes["control-h"];
/** 가장 긴 '대미지 딜러 · 울트라 전설' 의 1배 폭. */
const LONGEST_META = 119;

type Props = {
  /** 아직 모르면 undefined. */
  brawler: Brawler | undefined;
  /** 정보 창이 쓴다. 받는 중이거나 정보 문서가 없으면 null 이고 버튼을 두지 않는다. */
  items: BrawlerItems | null;
};

/** 브롤러 상세의 머리. 희귀도의 색은 초상 창과 비스듬한 끝에만 있다. */
export function BrawlerHero({ brawler, items }: Props): ReactNode {
  const { width } = useWindowDimensions();
  // 정보 문서가 없는 것을 창을 연 뒤에 알 수 있다. 연 창은 닫을 때까지 둔다
  const [opened, setOpened] = useState<BrawlerItems | null>(null);
  const shown = items ?? opened;
  const rarity = brawler ? brawlerRarityKey(brawler.rarity) : null;
  // 재기를 기다리면 긴 이름이 잘린 채 한 번 비친다. 화면의 폭으로 셈한다
  const room = Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"] - WORDS - space[12];
  const metaScale = Math.max(1, room / LONGEST_META);
  const metaHeight = textStyles.caption.lineHeight * Math.min(useFontScale(), metaScale);
  return (
    <Surface name="card">
      <View testID="brawler-hero" aria-busy={!brawler} style={styles.card}>
        {/* 둘로 나눠 칠하면 사이에 틈이 비친다 */}
        <Svg aria-hidden width={ART + CUT} height={HEIGHT} style={styles.tone}>
          <Path d={`M0 0H${ART + CUT}L${ART} ${HEIGHT}H0Z`} fill={rarity ? rarityColors[rarity].bg : colors.line} />
        </Svg>
        <View style={styles.art}>
          {rarity === "ultra" ? <UltraWave /> : null}
          <GameImage src={brawler?.portraitImageUrl} position="left bottom" style={StyleSheet.absoluteFill} />
        </View>
        <View style={styles.words}>
          <View style={styles.title}>
            {brawler ? (
              // 정보 버튼의 자리는 늘 뺀다. 버튼이 늦게 와도 이름의 크기가 그대로다
              <GameText size="name" width={room - space[2] - BUTTON}>{brawler.name}</GameText>
            ) : (
              <Skeleton width={72} height={20} />
            )}
            {brawler && shown ? <InfoButton brawler={brawler} items={shown} open={opened !== null} onOpenChange={(open) => setOpened(open ? shown : null)} /> : null}
          </View>
          <View testID="hero-meta" style={[styles.meta, { height: metaHeight }]}>
            {brawler ? (
              <Text type="caption" color="ink-2" lines={1} maxScale={metaScale}>
                {[roleLabel(brawler.role), rarityLabel(brawler.rarity)].filter(Boolean).join(" · ")}
              </Text>
            ) : (
              <Skeleton width={84} height={12} />
            )}
          </View>
        </View>
      </View>
    </Surface>
  );
}

type InfoButtonProps = { brawler: Brawler; items: BrawlerItems; open: boolean; onOpenChange: (open: boolean) => void };

function InfoButton({ brawler, items, open, onOpenChange }: InfoButtonProps) {
  const opener = useRef<HostInstance>(null);
  return (
    <>
      <IconButton ref={opener} icon="info" label={`${brawler.name} 정보`} color="ink" onPress={() => onOpenChange(true)} />
      {open ? <BrawlerInfoDialog brawler={brawler} items={items} opener={opener} onClose={() => onOpenChange(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { justifyContent: "center", height: HEIGHT, borderRadius: radius[16], overflow: "hidden", backgroundColor: colors.surface },
  tone: { position: "absolute", top: 0, left: 0 },
  art: { position: "absolute", top: 0, bottom: 0, left: 0, width: ART, overflow: "hidden" },
  words: { gap: space[2], paddingLeft: WORDS, paddingRight: space[12] },
  // 정보 버튼이 없어도 역할의 줄이 옮겨지지 않는다
  title: { flexDirection: "row", alignItems: "center", gap: space[2], minHeight: BUTTON },
  meta: { justifyContent: "center" },
});
