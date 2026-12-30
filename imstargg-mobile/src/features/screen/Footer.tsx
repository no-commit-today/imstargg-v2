import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { Gutter } from "~/ds/Gutter";
import { SMALL_LINK_HEIGHT, SmallLink } from "~/ds/SmallLink";
import { Text } from "~/ds/Text";
import { colors, space } from "~/ds/tokens";
import { TOUCH_MIN } from "~/ds/touch";
import { FAN_CONTENT_POLICY, openLink, WEB_ORIGIN } from "~/platform/openLink";

const POLICY = "Supercell's Fan Content Policy";

/** 홈과 소개의 끝. 바탕을 제스처 막대의 자리까지 칠한다. `feedback` 은 마지막 링크 자리에 놓는 의견 보내기다. */
export function Footer({ feedback }: { feedback: ReactNode }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  return (
    <View testID="footer" style={[styles.footer, { paddingBottom: Math.max(bottom, LINK_ROOM) }]}>
      <Gutter style={styles.content}>
        <View style={styles.links}>
          <SmallLink first spaced onPress={() => router.navigate(routes.about())}>소개</SmallLink>
          <SmallLink spaced onPress={() => openLink(`${WEB_ORIGIN}${routes.terms()}`)}>이용약관</SmallLink>
          <SmallLink spaced onPress={() => openLink(`${WEB_ORIGIN}${routes.privacy()}`)}>개인정보처리방침</SmallLink>
          {feedback}
        </View>
        <View style={styles.notice}>
          <Text type="caption" color="ink-3">{`${siteConfig.name}는 Supercell과 무관한 비공식 팬 앱입니다.`}</Text>
          <Text type="caption" color="ink-3">
            {`This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and Supercell is not responsible for it. For more information see ${POLICY}.`}
          </Text>
          <SmallLink onPress={() => openLink(FAN_CONTENT_POLICY)}>{POLICY}</SmallLink>
        </View>
      </Gutter>
    </View>
  );
}

/** 위아래로 넓힌 누르는 자리가 다음 줄의 것과 겹치지 않는 사이. */
const LINK_GAP = TOUCH_MIN - SMALL_LINK_HEIGHT;
/** 마지막 링크를 아래로 넓힌 만큼. 하단의 끝에서 스크롤이 자르므로 비워 둔다. */
const LINK_ROOM = LINK_GAP / 2;

const styles = StyleSheet.create({
  footer: { paddingTop: space[4], backgroundColor: colors.surface },
  content: { gap: space[8] },
  // 첫 글자가 내용의 시작선에 선다
  links: { flexDirection: "row", flexWrap: "wrap", rowGap: LINK_GAP, marginHorizontal: -space[12] },
  notice: { gap: space[4] },
});
