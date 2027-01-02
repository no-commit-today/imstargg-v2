import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { siteConfig } from "@/lib/site";
import { Gutter } from "~/ds/Gutter";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { FeedbackButton, FeedbackLink } from "~/features/feedback/FeedbackLink";
import { Footer } from "~/features/screen/Footer";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { env } from "~/platform/env";
import { FAN_CONTENT_POLICY, openLink } from "~/platform/openLink";
import { LicensesButton } from "./LicensesDialog";

/** 소개. 웹의 소개와 같은 글이고 사이트를 앱이라고 부른다. */
export function AboutScreen() {
  return (
    <ScreenScroll menu={null} footer={<Footer feedback={<FeedbackLink />} />}>
      <Gutter style={styles.page}>
        <Text type="title-2" role="heading">소개</Text>
        <View style={styles.section}>
          <Text type="title-section">다음 판, 조금 더 이기고 싶다면</Text>
          <Text type="prose">
            ImStarGG는 브롤스타즈를 좋아하는 사람이 만든 비공식 팬 앱이에요. 이번 맵에서 잘 나가는 브롤러가 누군지, 내 최근 25판은 어땠는지, 친구는 어떤 브롤러로 트로피를 올렸는지 태그 하나로 바로 볼 수 있어요.
          </Text>
          <Text type="prose">공략을 외울 필요는 없어요. 숫자는 ImStarGG가 챙길게요. 여러분은 다음 판만 생각하세요.</Text>
        </View>
        <Section title="면책 안내">
          <Text type="prose">
            ImStarGG는 Supercell과 무관한 비공식 팬 앱이며, Supercell로부터 제휴·후원·승인을 받지 않았습니다. 본 앱의 콘텐츠는 Supercell의 <InlineLink url={FAN_CONTENT_POLICY}>팬 콘텐츠 정책</InlineLink>을 따릅니다. 브롤스타즈(Brawl Stars) 및 관련 명칭·이미지의 모든 권리는 Supercell에 있습니다.
          </Text>
          <Text type="prose" color="ink-2">
            This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and Supercell is not responsible for it.
          </Text>
        </Section>
        <Section title="문의">
          <Text type="prose">서비스 관련 문의, 오류 제보, 데이터 정정 요청은 아래 이메일로 보내주세요. 앱의 “의견 보내기” 메뉴로도 의견을 보낼 수 있습니다.</Text>
          <Text type="prose">이메일: <InlineLink url={`mailto:${siteConfig.email}`}>{siteConfig.email}</InlineLink></Text>
          <View style={styles.button}><FeedbackButton /></View>
        </Section>
        <Section title="앱 정보">
          <Text type="prose">{`버전 ${env.NEXT_PUBLIC_APP_VERSION}`}</Text>
          <View style={styles.button}><LicensesButton /></View>
        </Section>
      </Gutter>
    </ScreenScroll>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text type="title-section" role="heading">{title}</Text>
      {children}
    </View>
  );
}

/** 글 속의 링크. */
function InlineLink({ url, children }: { url: string; children: string }) {
  return <Text type="prose" role="link" underline onPress={() => openLink(url)}>{children}</Text>;
}

const styles = StyleSheet.create({
  page: { gap: space[24], paddingTop: space[24] },
  section: { gap: space[12] },
  // 버튼이 폭을 다 쓰지 않는다
  button: { flexDirection: "row" },
});
