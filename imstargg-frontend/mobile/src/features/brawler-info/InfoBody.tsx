import { Fragment, useState } from "react";
import { StyleSheet, View } from "react-native";
import { UNKNOWN, type BrawlerInfo, type InfoBuffy, type InfoFigure, type InfoSentence, type InfoSkill } from "@/domains/brawler/info";
import type { BrawlerItem, BrawlerItems } from "@/domains/brawler/model";
import { formatNumber } from "@/lib/format";
import { GameImage, type GameArtPath } from "~/ds/GameImage";
import { DetailList } from "~/ds/table/DetailList";
import { Text } from "~/ds/Text";
import { colors, space } from "~/ds/tokens";

type Props = {
  info: BrawlerInfo;
  /** 아이템의 이름과 그림. 문서에는 없다. */
  items: BrawlerItems;
  /** 가젯 · 버피 부분이 놓인 자리를 한 번 알린다. 알릴 때까지 본문은 투명해 맨 위가 번쩍이지 않는다. */
  onItemsLayout?: (y: number) => void;
};

/** 브롤러의 설명과 수치, 공격, 아이템. */
export function InfoBody({ info, items, onItemsLayout }: Props) {
  const entries = itemEntries(info, items);
  const [placed, setPlaced] = useState(!onItemsLayout || !entries.length);
  // 안드로이드는 자리를 화면보다 먼저 알려 줄 수 있다. 한 박자 뒤에는 본문이 다 커져 있다
  const place = (y: number) =>
    requestAnimationFrame(() => {
      onItemsLayout?.(y);
      setPlaced(true);
    });
  return (
    <View style={!placed && styles.hidden}>
      <Sentence sentence={info.description} />
      <Figures figures={[{ name: "체력", value: withCommas(info.health) }, { name: "이동 속도", value: withCommas(info.movementSpeed) }]} />
      {info.attack || info.super ? (
        <View style={styles.part}>
          <PartTitle>일반 · 특수 공격</PartTitle>
          <Skill skill={info.attack} src="/assets/icon_info_attack_ink.png" unnamed="일반 공격" />
          <Skill skill={info.super} src="/assets/icon_info_super_ink.png" unnamed="특수 공격" />
        </View>
      ) : null}
      {entries.length ? (
        <View testID="info-items" style={styles.part} onLayout={placed ? undefined : ({ nativeEvent }) => place(nativeEvent.layout.y)}>
          <PartTitle>가젯 · 버피</PartTitle>
          {entries.map(({ item, seconds, description, buffy }) => (
            <Fragment key={item.id}>
              <NameLine src={item.imageUrl} name={item.name} seconds={seconds} />
              <Sentence sentence={description} />
              <Buffy buffy={buffy} />
            </Fragment>
          ))}
        </View>
      ) : null}
    </View>
  );
}

type Entry = { item: BrawlerItem; seconds?: string | null; description: InfoSentence | null; buffy: InfoBuffy | null };

/** 문서에 있는 아이템을 가젯 · 스타파워 · 하이퍼차지 차례로. */
function itemEntries({ gadgets, starPowers, hyperCharge }: BrawlerInfo, items: BrawlerItems): Entry[] {
  return [
    ...items.gadgets.flatMap((item) => {
      const gadget = gadgets[item.id];
      return gadget ? { item, seconds: secondsOf("재사용 대기", gadget.cooldown), ...gadget } : [];
    }),
    ...items.starPowers.flatMap((item) => {
      const starPower = starPowers[item.id];
      return starPower ? { item, ...starPower } : [];
    }),
    ...(hyperCharge && items.hyperCharge ? [{ item: items.hyperCharge, seconds: secondsOf("지속", hyperCharge.duration), ...hyperCharge }] : []),
  ];
}

/** 모르는 초는 이름째로 뺀다. */
const secondsOf = (name: string, value: string | null) => (value && value !== UNKNOWN ? `${name} ${value}초` : null);
/** 단계 낱말은 그대로 둔다. */
const withCommas = (value: string) => (/^-?\d+$/.test(value) ? formatNumber(Number(value)) : value);

function Sentence({ sentence }: { sentence: InfoSentence | null }) {
  if (!sentence) return null;
  return (
    <Text type="body-compact" color="ink-2">
      {sentence.texts.map(({ text, emphasis, value }, i) => (emphasis || value ? <Text key={i} type="body-compact-strong">{text}</Text> : text))}
    </Text>
  );
}

function Figures({ figures }: { figures: readonly InfoFigure[] }) {
  if (!figures.length) return null;
  return (
    <View style={styles.figures}>
      <DetailList items={figures.map(({ name, value }) => ({ term: name, value: value === UNKNOWN ? <UnknownValue /> : value }))} />
    </View>
  );
}

const UnknownValue = () => <Text type="body-compact-strong" color="ink-3" aria-label="알 수 없음">–</Text>;

const PartTitle = ({ children }: { children: string }) => <Text type="label" color="ink-2" role="heading">{children}</Text>;

function Skill({ skill, src, unnamed }: { skill: InfoSkill | null; src: GameArtPath; unnamed: string }) {
  if (!skill) return null;
  return (
    <>
      <NameLine src={src} name={skill.name === UNKNOWN ? unnamed : skill.name} />
      <Sentence sentence={skill.description} />
      <Figures figures={skill.figures} />
    </>
  );
}

function Buffy({ buffy }: { buffy: InfoBuffy | null }) {
  if (!buffy?.description && !buffy?.difference) return null;
  const seconds = [secondsOf("재사용 대기", buffy.cooldown), secondsOf("지속", buffy.duration)].filter(Boolean).join(" · ");
  return (
    <>
      <NameLine name="버피" seconds={seconds} />
      <Sentence sentence={buffy.description} />
      <Sentence sentence={buffy.difference} />
    </>
  );
}

/** 공격 · 아이템 · 버피의 이름 줄. 초는 오른쪽 끝에 선다. */
function NameLine({ src, name, seconds }: { src?: string | null; name: string; seconds?: string | null }) {
  return (
    <View collapsable={false} style={styles.line}>
      <GameImage src={src} style={styles.image} />
      <Text type="body-compact-strong" style={styles.name}>{name}</Text>
      {seconds ? <Text type="caption" color="ink-3">{seconds}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  figures: { marginTop: space[12] },
  part: { gap: space[8], marginTop: space[16], paddingTop: space[16], borderTopWidth: 1, borderTopColor: colors.line },
  line: { flexDirection: "row", alignItems: "center", gap: space[8] },
  image: { width: 24, height: 24 },
  name: { flex: 1 },
});
