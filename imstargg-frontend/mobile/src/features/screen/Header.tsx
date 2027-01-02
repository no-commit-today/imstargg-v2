import { useRouter } from "expo-router";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { IconButton } from "~/ds/Button";
import { GameImage } from "~/ds/GameImage";
import { CONTENT_MAX } from "~/ds/Gutter";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, sizes, space } from "~/ds/tokens";
import { TOUCH_MIN } from "~/ds/touch";
import { HEADER_HEIGHT } from "./headerState";
import { useOpenMenu } from "./useOpenMenu";

export type Menu = "brawlers" | "events" | "rankings";

const MENUS = [
  { key: "brawlers", name: "브롤러", href: routes.brawlers() },
  { key: "events", name: "이벤트", href: routes.events() },
  { key: "rankings", name: "랭킹", href: routes.rankings() },
] as const satisfies readonly { key: Menu; name: string; href: string }[];

/** 뒤로 버튼 · 로고 · 메뉴 셋 · 검색이 한 줄에 드는 폭. */
const ROOMY = 332;

export interface HeaderProps {
  /** 켜지는 메뉴. 홈 · 검색 · 플레이어처럼 어느 메뉴에도 들지 않으면 null. */
  menu: Menu | null;
  /** 켜진 메뉴의 목록이 아니라 그 아래의 상세다. */
  parent?: boolean;
  /** home 은 로고와 검색이, search 는 검색이 본문에 있어 헤더에서 뺀다. */
  variant?: "home" | "search";
  /** 지금 목록의 메뉴를 다시 누른 것. */
  onPressCurrent: () => void;
}

/** 화면 맨 위 줄. 바탕은 화면 끝까지 닿고 안의 것은 내용의 폭 안에 선다. */
export function Header({ menu, parent = false, variant, onPressCurrent }: HeaderProps) {
  const router = useRouter();
  const openMenu = useOpenMenu();
  const { width } = useWindowDimensions();
  const home = variant === "home";
  // 안드로이드는 기기에 뒤로 가기가 있다
  const back = Platform.OS === "ios" && !home && (menu === null || parent);
  const logo = !home && (!back || width >= ROOMY);
  return (
    <Surface name="header">
      <View testID="header" style={styles.band}>
        <View style={[styles.row, home && styles.home]}>
          {back ? <IconButton icon="chevron-left" label="뒤로" color="ink" onPress={() => router.back()} /> : null}
          {logo ? (
            <Pressable role="link" aria-label={siteConfig.name} onPress={() => router.dismissTo(routes.home())} hitSlop={LOGO_SLOP} style={styles.logo}>
              <GameImage src={siteConfig.icon} style={styles.mark} />
            </Pressable>
          ) : null}
          <View style={styles.menus}>
            {MENUS.map(({ key, name, href }) => {
              const on = key === menu;
              return (
                <Pressable
                  key={key}
                  role="link"
                  aria-selected={on}
                  onPress={() => (on && !parent ? onPressCurrent() : openMenu(href))}
                  style={[styles.menu, on && styles.on]}
                >
                  {({ pressed }) => <Text type={on ? "tab-strong" : "tab"} color={on || pressed ? "ink" : "ink-2"}>{name}</Text>}
                </Pressable>
              );
            })}
          </View>
          {variant ? null : <IconButton icon="search" label="통합 검색" role="link" onPress={() => router.navigate(routes.search())} />}
        </View>
      </View>
    </Surface>
  );
}

const SIZE = sizes["control-h"];
/** 로고의 오른쪽은 메뉴가 덮으므로 모자란 폭을 왼쪽 여백으로만 넓힌다. */
const LOGO_SLOP = { left: TOUCH_MIN - SIZE };
const LINE = 2;

const styles = StyleSheet.create({
  band: { backgroundColor: colors["header-bg"] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    width: "100%",
    maxWidth: CONTENT_MAX,
    height: HEADER_HEIGHT,
    paddingLeft: space[8],
    paddingRight: space[4],
  },
  // 첫 메뉴의 글자가 내용의 시작선에 선다
  home: { paddingLeft: space[2] },
  logo: { alignItems: "center", justifyContent: "center", width: SIZE, height: "100%" },
  mark: { width: 36, height: 36 },
  menus: { flex: 1, flexDirection: "row", height: "100%" },
  // 켜진 메뉴의 아래 선만큼 위에도 두어 글자가 가운데에 남는다
  menu: { justifyContent: "center", height: "100%", paddingHorizontal: 14, borderTopWidth: LINE, borderBottomWidth: LINE, borderColor: "transparent" },
  on: { borderBottomColor: colors["header-ink"] },
});
