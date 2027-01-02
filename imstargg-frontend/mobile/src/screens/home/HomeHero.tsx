import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { Button } from "~/ds/Button";
import { GameImage } from "~/ds/GameImage";
import { Gutter } from "~/ds/Gutter";
import { Icon } from "~/ds/Icon";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, radius, sizes, space } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";
import { TagGuideButton } from "~/features/tag-guide/TagGuideButton";

const FIELD_HEIGHT = sizes["control-h"];

/** 홈의 머리: 로고 · 제목 · 검색으로 가는 칸 · 태그 찾는 법. 바닥의 양 끝에 그림이 하나씩 선다. */
export function HomeHero() {
  const router = useRouter();
  const openSearch = () => router.navigate(routes.search());
  return (
    <Surface name="header">
      <View testID="home-hero" style={styles.band}>
        <Gutter style={styles.content}>
          <GameImage src="/assets/shelly_default.webp" style={styles.left} />
          <GameImage src="/assets/spike_default.webp" style={styles.right} />
          <GameImage src={siteConfig.logo} alt={siteConfig.name} style={styles.logo} />
          <Text type="body-compact" color="ink-2" align="center" role="heading">브롤스타즈 전적 · 브롤러 통계</Text>
          <Surface name="card">
            <View style={styles.box}>
              {/* 글은 검색 화면에서 적는다. 입력 칸을 두면 돌아올 때 초점이 남아 다시 넘어갈 수 있다 */}
              <Pressable role="link" aria-label="통합 검색" onPress={openSearch} hitSlop={touchSlop({ height: FIELD_HEIGHT })} style={styles.field}>
                <Icon name="search" color={colors["ink-3"]} />
                <Text type="field" color="ink-3" lines={1} style={styles.placeholder}>#태그 또는 이름</Text>
              </Pressable>
              <Button variant="primary" role="link" onPress={openSearch}>검색</Button>
            </View>
          </Surface>
          <TagGuideButton />
        </Gutter>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  band: { backgroundColor: colors["header-bg"] },
  content: { alignItems: "center", paddingTop: space[32], paddingBottom: space[40] },
  left: { position: "absolute", bottom: 0, left: 20, height: 104, aspectRatio: 332 / 720 },
  right: { position: "absolute", bottom: 0, right: 12, height: 80, aspectRatio: 618 / 560 },
  logo: { height: 40, aspectRatio: 933 / 219, marginBottom: space[12] },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[8],
    alignSelf: "stretch",
    marginTop: space[24],
    marginBottom: space[12],
    padding: space[6],
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  field: { flex: 1, flexDirection: "row", alignItems: "center", gap: space[8], height: FIELD_HEIGHT, paddingLeft: space[12] },
  // 글자 줄의 반올림 때문에 입력 칸의 안내 글보다 1 위에 놓인다
  placeholder: { flexShrink: 1, top: 1 },
});
