import { useState } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { GameImage } from "./GameImage";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { radius, rarityColors } from "./tokens";
import { UltraWave } from "./UltraWave";

export type Rarity = keyof typeof rarityColors;

/** 초상은 자르지 않으므로 칸의 폭을 그림의 비율에 맞춘다. */
const PORTRAIT_RATIO = 1000 / 617;
const SIZES = {
  24: { corner: radius[4], initial: "badge-small" },
  32: { corner: radius[6], initial: "badge" },
  64: { corner: radius[8], initial: "badge-large" },
} as const;
/** 부모의 폭을 채운 칸의 첫 글자와 원은 이 높이의 칸의 것이다. */
const FILLED = { fill: 64, column: 32 } as const;

type Props = {
  name: string;
  imageUrl: string | null | undefined;
  /**
   * 칸의 높이. fill 과 column 은 부모의 폭을 다 쓰고 높이가 초상의 비율을 따른다.
   * fill 의 모서리는 부모가 자르고, column 의 모서리는 32 칸의 것이다.
   */
  size?: keyof typeof SIZES | keyof typeof FILLED;
  /** 이름이 옆에 보이는 자리에서는 읽지 않는다. */
  decorative?: boolean;
} & ({ type?: "portrait"; rarity: Rarity | null } | { type: "pin" | "player" | "club"; rarity?: never });

/** 브롤러 · 플레이어 · 클럽의 얼굴 자리. 그림이 없거나 받지 못하면 첫 글자를, 클럽은 정한 클럽 그림을 보인다. */
export function BrawlerAvatar({ name, imageUrl, size = 32, decorative = false, type = "portrait", rarity }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const palette = useColors();
  const missing = !imageUrl || failedUrl === imageUrl;
  const height = typeof size === "string" ? FILLED[size] : size;
  const { corner, initial } = SIZES[height];
  const tone = rarity ? rarityColors[rarity] : { bg: palette.fill, ink: palette["ink-2"] };

  const neutral = type === "player" || type === "club";
  // 핀은 바탕도 모서리도 없고, 그림이 없을 때만 원을 두른다
  const emptyPin = type === "pin" && missing;
  const pinCorner = emptyPin ? radius.pill : 0;
  const borderRadius = type === "pin" ? pinCorner : corner;
  const borderColor = emptyPin ? palette["line-control"] : palette.line;
  const box: ViewStyle =
    typeof size === "string"
      ? { width: "100%", aspectRatio: PORTRAIT_RATIO, borderRadius: size === "column" ? borderRadius : undefined }
      : { width: type === "portrait" ? Math.round(size * PORTRAIT_RATIO) : size, height: size, borderRadius };

  return (
    <View
      accessible={!decorative}
      aria-hidden={decorative}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      style={[styles.box, box, type !== "pin" && { backgroundColor: tone.bg }]}
    >
      {/* 칸에 테두리를 주면 그림이 그 안으로 줄어든다 */}
      {neutral || emptyPin ? <View style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor, borderRadius }]} /> : null}
      {rarity === "ultra" ? <UltraWave /> : null}
      {missing && type === "club" ? <GameImage src="/assets/icon_club_league_masters.webp" style={StyleSheet.absoluteFill} /> : null}
      {missing && type !== "club" ? (
        <View style={rarity === "ultra" && [styles.ultraInitial, { width: height * 0.72 }]}>
          <Text type={initial} ink={tone.ink} fixed>
            {Array.from(name.trim())[0]}
          </Text>
        </View>
      ) : null}
      <GameImage
        src={imageUrl}
        style={StyleSheet.absoluteFill}
        onLoad={() => setFailedUrl(null)}
        onError={() => setFailedUrl(imageUrl ?? null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  /** 물결 위에서도 첫 글자가 읽히게 받치는 원. */
  ultraInitial: {
    alignItems: "center",
    justifyContent: "center",
    aspectRatio: 1,
    borderRadius: radius.pill,
    backgroundColor: rarityColors.ultra.bg,
  },
});
