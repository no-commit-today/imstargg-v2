import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { Gutter } from "~/ds/Gutter";
import { Text } from "~/ds/Text";
import { colors, space } from "~/ds/tokens";
import { TOUCH_MIN, touchSlop } from "~/ds/touch";
import { openLink, WEB_ORIGIN } from "~/platform/openLink";

const POLICY = "Supercell's Fan Content Policy";
const POLICY_URL = "https://www.supercell.com/fan-content-policy";

/** 홈과 소개의 끝. 바탕을 제스처 막대의 자리까지 칠한다. */
export function Footer() {
  const { bottom } = useSafeAreaInsets();
  return (
    <View testID="footer" style={[styles.footer, { paddingBottom: Math.max(bottom, LINK_ROOM) }]}>
      <Gutter style={styles.content}>
        <View style={styles.links}>
          <FooterLink spaced url={`${WEB_ORIGIN}${routes.terms()}`}>이용약관</FooterLink>
          <FooterLink spaced url={`${WEB_ORIGIN}${routes.privacy()}`}>개인정보처리방침</FooterLink>
        </View>
        <View style={styles.notice}>
          <Text type="caption" color="ink-3">{`${siteConfig.name}는 Supercell과 무관한 비공식 팬 앱입니다.`}</Text>
          <Text type="caption" color="ink-3">
            {`This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and Supercell is not responsible for it. For more information see ${POLICY}.`}
          </Text>
          <FooterLink url={POLICY_URL}>{POLICY}</FooterLink>
        </View>
      </Gutter>
    </View>
  );
}

/** 바깥을 여는 링크. spaced 는 옆 링크와의 사이를 누르는 자리로 채운다. */
function FooterLink({ url, spaced, children }: { url: string; spaced?: boolean; children: string }) {
  return (
    <Pressable role="link" onPress={() => openLink(url)} hitSlop={LINK_SLOP} style={[styles.link, spaced && styles.spaced]}>
      {({ pressed }) => <Text type="caption" color={pressed ? "ink" : "ink-2"} underline>{children}</Text>}
    </Pressable>
  );
}

const LINK_HEIGHT = 44;
const LINK_SLOP = touchSlop({ height: LINK_HEIGHT });
/** 마지막 링크를 아래로 넓힌 만큼. 하단의 끝에서 스크롤이 자르므로 비워 둔다. */
const LINK_ROOM = (TOUCH_MIN - LINK_HEIGHT) / 2;

const styles = StyleSheet.create({
  footer: { paddingTop: space[4], backgroundColor: colors.surface },
  content: { gap: space[8] },
  // 첫 글자가 내용의 시작선에 선다
  links: { flexDirection: "row", marginHorizontal: -space[12] },
  notice: { gap: space[4] },
  link: { alignSelf: "flex-start", justifyContent: "center", minHeight: LINK_HEIGHT },
  spaced: { paddingHorizontal: space[12] },
});
