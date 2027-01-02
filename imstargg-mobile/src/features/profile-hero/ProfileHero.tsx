import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { Skeleton } from "~/ds/Skeleton";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, radius, sizes, space, textStyles } from "~/ds/tokens";
import { isRenewalBelow } from "./isRenewalBelow";

const FACE = sizes["avatar-64"];
const BUTTON = sizes["control-h"];
const CHIP = 20;
/** 흰 기록이 어두운 띠에 걸치는 높이. */
const OVERLAP = space[32];

type Props = {
  /** 얼굴 64. */
  face: ReactNode;
  /** 아직 모르면 null. */
  name: string | null;
  tag: string;
  /** 태그를 복사하는 버튼. 기다리는 동안에는 주지 않는다. */
  copy?: ReactNode;
  /** 태그 아래의 칩(클럽의 가입 유형). */
  chip?: ReactNode;
  button: ReactNode;
  status: (align: "left" | "right") => ReactNode;
  /** 두 칸씩 놓는다. 값이 없는 칸은 넣지 않는다. */
  records: readonly ReactNode[];
  /** 기록 아래의 작은 줄(플레이어). */
  lines?: ReactNode;
};

/**
 * 플레이어와 클럽의 머리. 버튼은 이름 옆에, 문구는 태그 옆에 둔다. 좁거나 글자가 크면 둘을 얼굴 아래 한 줄로 내린다.
 * 이름 묶음과 갱신 묶음의 높이는 글자 배율로 셈해 저마다 가운데에 맞춘다. 문구가 길어져도 위의 것은 움직이지 않는다.
 */
export function ProfileHero({ face, name, tag, copy, chip, button, status, records, lines }: Props): ReactNode {
  const { width } = useWindowDimensions();
  const scale = useFontScale();
  const below = isRenewalBelow(width, scale);

  const nameHeight = textStyles["title-2"].lineHeight * scale;
  const smallHeight = textStyles.caption.lineHeight * scale;
  const who = nameHeight + space[2] + smallHeight + (chip ? space[2] + CHIP * scale : 0);
  const renewal = BUTTON + space[4] + smallHeight;
  const row = Math.max(FACE, who, below ? 0 : renewal);
  const nameTop = (row - who) / 2;
  const buttonTop = (row - renewal) / 2;
  // 옆에서는 태그의 줄이 버튼의 줄 다음이라, 이름 바로 밑까지 끌어 올린다
  const tagMargins = below
    ? { marginTop: space[2], marginBottom: nameTop + space[12] }
    : { marginTop: nameTop + nameHeight + space[2] - (buttonTop + BUTTON) };

  // 보는 중에 갈래가 바뀌어도 새로 만들지 않고 차례만 바꾸게 한 부모 안에 둔다. 새로 만들면 복사의 체크가 사라진다
  const nameLine = (
    <View key="name" style={[below ? styles.line : styles.name, { marginTop: nameTop }]}>
      {name === null ? (
        <View style={{ paddingVertical: space[4] * scale }}><Skeleton width={120} height={20} /></View>
      ) : (
        <Text type="title-2" role="heading" lines={1}>{name}</Text>
      )}
    </View>
  );
  const tagLine = (
    <View key="tag" style={[styles.who, below && styles.line, tagMargins]}>
      <View style={styles.tag}>
        <Text type="caption" color="ink-2">{tag}</Text>
        {copy}
      </View>
      {chip}
    </View>
  );
  const buttonBox = <View key="button" style={below ? styles.underFace : { marginTop: buttonTop }}>{button}</View>;
  const statusBox = <View key="status" style={below ? styles.besideButton : styles.underButton}>{status(below ? "left" : "right")}</View>;

  return (
    <View>
      <View style={styles.band}>
        <Surface name="profile">
          <Gutter style={styles.bandInner}>
            <View style={styles.head}>
              <View style={[styles.face, { top: (row - FACE) / 2 }]}>{face}</View>
              {below
                ? [nameLine, tagLine, buttonBox, statusBox]
                : [nameLine, buttonBox, <View key="break" style={styles.line} />, tagLine, statusBox]}
            </View>
          </Gutter>
        </Surface>
      </View>
      <Gutter style={styles.over}>
        <Surface name="card">
          <View style={styles.records}>
            {records.map((record, i) =>
              i % 2 ? null : (
                <View key={i} style={styles.pair}>
                  {/* 자리만 잡는 View 는 안드로이드에서 사라져, 옆 칸의 줄과 섞여 읽힌다 */}
                  <View collapsable={false} style={styles.cell}>{record}</View>
                  <View collapsable={false} style={styles.cell}>{records[i + 1]}</View>
                </View>
              ),
            )}
          </View>
        </Surface>
        {lines ? <View style={styles.lines}>{lines}</View> : null}
      </Gutter>
    </View>
  );
}

/** 기록의 값이 커지는 배율. 그림 20 과 틈을 뺀 자리에 가장 긴 랭크 '다이아몬드 III'(104)가 든다. 폭 360 에서는 1.3 보다 작다. */
function useValueScale(): number {
  const width = Math.min(useWindowDimensions().width, CONTENT_MAX) - 2 * sizes["gutter-mobile"];
  const cell = (width - 3 * space[12]) / 2;
  return Math.min(useFontScale(), Math.max(1, (cell - 20 - space[4]) / 104));
}

type RecordProps = {
  label: string;
  value: string;
  image?: string | null;
  imageSize?: 16 | 20;
  /** 값에 딸린 작은 수. 자리가 모자라면 아래로 내려간다. */
  aside?: string;
  /** 작은 줄. 따로 읽고 누른다. */
  children?: ReactNode;
};

/** 기록 한 칸. */
export function ProfileRecord({ label, value, image, imageSize = 16, aside, children }: RecordProps): ReactNode {
  const valueScale = useValueScale();
  return (
    <View style={styles.record}>
      <View accessible aria-label={[label, value, aside].filter(Boolean).join(", ")} style={styles.record}>
        <Text type="label" color="ink-3">{label}</Text>
        <View style={styles.values}>
          <View style={styles.value}>
            <GameImage src={image} style={{ width: imageSize, height: imageSize }} />
            <Text type="title-2" maxScale={valueScale}>{value}</Text>
          </View>
          {aside ? <Text type="label" color="ink-2">{aside}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/** 기다리는 동안의 기록 한 칸. 이름을 모르면 이름도 덩어리다. `lines` 는 작은 줄의 폭이다. */
export function WaitingRecord({ label, lines }: { label?: string; lines: readonly number[] }): ReactNode {
  const height = textStyles["title-2"].lineHeight * useValueScale();
  return (
    <View style={styles.record}>
      {label ? <Text type="label" color="ink-3">{label}</Text> : <WaitingLine width={80} />}
      <View style={[styles.waitingValue, { height }]}><Skeleton width={104} height={20} /></View>
      {lines.map((width, i) => <WaitingLine key={i} width={width} />)}
    </View>
  );
}

/** 작은 글 한 줄의 자리. */
export function WaitingLine({ width }: { width: number }): ReactNode {
  const scale = useFontScale();
  return <View style={{ paddingVertical: space[2] * scale }}><Skeleton width={width} height={12} /></View>;
}

const styles = StyleSheet.create({
  band: { backgroundColor: colors["header-bg"] },
  bandInner: { paddingTop: space[16], paddingBottom: OVERLAP + space[12] },
  // 얼굴은 두 줄에 걸치므로 줄에 넣지 않고 왼쪽을 비운 자리에 둔다.
  // alignItems 를 주지 않는다. 줄을 넘기는 칸에서 기기(Yoga)는 늘이지 않은 것의 위 여백을 자리에 넣지 않는다
  head: { flexDirection: "row", flexWrap: "wrap", columnGap: space[12], paddingLeft: FACE + space[12] },
  face: { position: "absolute", left: 0 },
  /** 한 줄을 다 쓴다. */
  line: { width: "100%" },
  name: { flex: 1 },
  who: { alignItems: "flex-start", gap: space[2] },
  tag: { flexDirection: "row", alignItems: "center", gap: space[8] },
  /** 태그와 한 줄에 들지 않으면 다음 줄의 오른쪽 끝에 선다. */
  underButton: { marginTop: space[4], marginLeft: "auto" },
  underFace: { marginLeft: -(FACE + space[12]) },
  besideButton: { flex: 1, alignSelf: "center" },
  over: { marginTop: -OVERLAP },
  records: { gap: space[12], padding: space[12], borderRadius: radius[16], backgroundColor: colors.surface },
  pair: { flexDirection: "row", gap: space[12] },
  cell: { flex: 1 },
  record: { gap: space[2] },
  values: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[4] },
  value: { flexDirection: "row", alignItems: "center", gap: space[4] },
  waitingValue: { justifyContent: "center" },
  lines: { gap: space[4], marginTop: space[12] },
});
