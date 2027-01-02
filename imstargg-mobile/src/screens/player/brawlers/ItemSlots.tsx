import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import { buildItems, buildSlots } from "@/domains/player/ownedBuild";
import type { OwnedRow } from "@/features/owned-brawlers/ownedRows";
import { GameImage } from "~/ds/GameImage";
import { useColors } from "~/ds/Surface";
import { colors, radius, sizes, space } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";
import { BrawlerInfoDialog } from "~/features/brawler-info/BrawlerInfoDialog";

/** 빌드의 칸 줄. 칸은 작아 누를 수 없고, 줄 전체를 누르면 정보 창이 가젯 · 버피에서 열린다. */
export function ItemSlots({ brawler, owned }: Pick<OwnedRow, "brawler" | "owned">): ReactNode {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  const pressedBg = useColors()["surface-hover"];
  const { gadgets, starPowers, hyperCharges, gears, buffies } = buildSlots(owned);
  const groups = [
    { slots: gadgets },
    { slots: starPowers },
    { slots: hyperCharges, style: styles.round },
    { slots: gears },
    { slots: buffies, style: styles.buffy },
  ].filter(({ slots }) => slots.length > 0);
  return (
    <>
      <Pressable
        ref={opener}
        role="button"
        aria-label={`${brawler.name} 빌드 정보`}
        onPress={() => setOpen(true)}
        hitSlop={touchSlop({ height: sizes["control-h"] })}
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: pressedBg }]}
      >
        <View testID="item-slots" style={styles.slots}>
          {groups.map(({ slots, style }, g) =>
            slots.map((slot, i) => (
              <View
                key={`${g}-${i}`}
                style={[styles.slot, style, !slot.owned && styles.missing, i === slots.length - 1 && g < groups.length - 1 && styles.groupEnd]}
              >
                <GameImage src={slot.imageUrl} style={[styles.image, !slot.owned && styles.faded]} />
              </View>
            )),
          )}
        </View>
      </Pressable>
      {open ? <BrawlerInfoDialog brawler={brawler} items={buildItems(owned)} atItems opener={opener} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const GAP = space[2];

const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: sizes["control-h"],
    marginHorizontal: -space[4],
    paddingHorizontal: space[4],
    borderRadius: radius[6],
  },
  // 기어의 수가 브롤러마다 달라, 폭에 들지 않으면 칸 단위로 다음 줄로 꺾인다
  slots: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: GAP },
  slot: { width: 22, height: 22, overflow: "hidden", borderWidth: 1, borderColor: colors["line-control"], borderRadius: radius[4], backgroundColor: colors.fill },
  round: { borderRadius: radius.pill },
  buffy: { width: 16, height: 16, borderRadius: radius.pill },
  missing: { borderStyle: "dashed", backgroundColor: "transparent" },
  // 종류 사이는 양옆의 틈에 6 을 더한다. 앞 칸에 붙여, 여기서 꺾여도 다음 줄이 시작선에 선다
  groupEnd: { marginRight: space[6] + GAP },
  image: { width: "100%", height: "100%" },
  faded: { opacity: 0.35 },
});
