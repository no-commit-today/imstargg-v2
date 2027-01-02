import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon } from "~/ds/Icon";
import { colors, radius, sizes } from "~/ds/tokens";

const ICONS = { player: "user", club: "shield" } as const;

/** 아직 모으지 않은 플레이어나 클럽의 얼굴 자리. */
export const LoadTile = ({ type }: { type: keyof typeof ICONS }): ReactNode => (
  <View style={styles.tile}>
    <Icon name={ICONS[type]} color={colors["ink-2"]} />
  </View>
);

const styles = StyleSheet.create({
  tile: {
    alignItems: "center",
    justifyContent: "center",
    width: sizes["avatar-32"],
    height: sizes["avatar-32"],
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius[6],
    backgroundColor: colors.fill,
  },
});
