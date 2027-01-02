import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Platform, StyleSheet, View, type HostInstance } from "react-native";
import { createFeedback } from "@/domains/feedback/api";
import type { FeedbackRating } from "@/domains/feedback/dto";
import { RATING_OPTIONS, validateFeedbackContent } from "@/domains/feedback/model";
import { Button } from "~/ds/Button";
import { FilterChips } from "~/ds/choices";
import { Dialog } from "~/ds/Dialog";
import { moveReader } from "~/ds/moveReader";
import { Text } from "~/ds/Text";
import { TextArea } from "~/ds/TextArea";
import { space } from "~/ds/tokens";
import { env } from "~/platform/env";

type Unsent = { rating: FeedbackRating | ""; content: string };

const EMPTY: Unsent = { rating: "", content: "" };
/** 보내지 않고 닫은 의견. 밖을 잘못 눌러 닫혀도 다시 열면 이어 쓴다. 앱을 끄면 사라진다. */
let unsent = EMPTY;
export const clearUnsent = (): void => void (unsent = EMPTY);

/** 적을 수 있는 글. 서버의 끝 2,000 에서 앱이 붙이는 줄의 자리를 뺀다. */
export const CONTENT_MAX = 1950;

/** 글 끝에 붙이는 줄. 서버에는 앱과 버전을 적는 칸이 없다. */
export const senderLine = (version: string, os: string, osVersion: string | number): string =>
  `[${version ? `앱 ${version}` : "앱"} · ${os === "ios" ? "iOS" : "안드로이드"} ${osVersion}]`;

/** 안드로이드의 `Version` 은 API 번호라 사람이 읽는 판을 따로 읽는다. */
const osVersion = () => (Platform.OS === "android" ? Platform.constants.Release : Platform.Version);

const SENDING = { mutationKey: ["feedback"] };

/** 의견을 보낸다. 창을 닫아도 보내던 것은 이어지고, 다시 연 창은 같은 키로 그것을 찾아 결과를 보인다. */
function useSendFeedback() {
  const client = useQueryClient();
  // 창이 없을 때 끝나도 글을 비운다. 결과는 남겨 둔 글처럼 앱을 끌 때까지 기억한다
  const { mutate } = useMutation({
    ...SENDING,
    mutationFn: createFeedback,
    onMutate: () => unsent,
    // 보내는 동안 더 적었으면 그 글은 가지 않았으니 남긴다
    onSuccess: (_created, _feedback, sending) => {
      if (unsent === sending) clearUnsent();
    },
    gcTime: Infinity,
  });
  const last = useMutationState({ filters: SENDING }).at(-1);
  // 열기 전에 다 보낸 것과, 글을 지워 버린 실패는 이 창의 결과가 아니다
  const [before] = useState(last?.status === "success" || (last?.status === "error" && !unsent.content) ? last : undefined);
  return {
    status: last && last !== before ? last.status : "idle",
    send: (rating: FeedbackRating, content: string) => {
      // 버튼은 다음 그림에서야 잠긴다
      if (client.isMutating(SENDING)) return;
      mutate({ rating, content: `${content}\n${senderLine(env.NEXT_PUBLIC_APP_VERSION, Platform.OS, osVersion())}` });
    },
  };
}

type Props = { onClose: () => void; opener: RefObject<HostInstance | null> };

/** 만족도와 의견을 적어 보내는 창. 그리는 동안 열려 있다. */
export function FeedbackDialog({ onClose, opener }: Props): ReactNode {
  return (
    <Dialog title="의견 보내기" opener={opener} onClose={onClose}>
      <FeedbackForm onClose={onClose} />
    </Dialog>
  );
}

function FeedbackForm({ onClose }: Pick<Props, "onClose">) {
  const [{ rating, content }, setForm] = useState(unsent);
  const { status, send } = useSendFeedback();
  const sent = status === "success";
  const busy = status === "pending";
  const check = validateFeedbackContent(content);

  const change = (next: Partial<Unsent>) => {
    unsent = { rating, content, ...next };
    setForm(unsent);
  };

  // 누른 버튼이 사라지므로 읽기 초점을 결과로 옮긴다
  const result = useRef<HostInstance>(null);
  useEffect(() => {
    if (sent) moveReader(result);
  }, [sent]);

  if (sent) {
    return (
      <View style={styles.form}>
        <Text ref={result} type="body-compact" color="ink-2">의견을 보냈어요</Text>
        <View style={styles.actions}>
          <Button variant="secondary" onPress={onClose}>닫기</Button>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.form}>
      <FilterChips label="만족도" value={rating} options={RATING_OPTIONS} onValueChange={(value) => change({ rating: value })} />
      <TextArea label="의견" value={content} onValueChange={(value) => change({ content: value })} maxLength={CONTENT_MAX} />
      <View style={styles.actions}>
        {/* 비어 있어도 둔다. 글이 바뀌어야 스스로 읽힌다 */}
        <View aria-live="polite" collapsable={false} style={styles.failure}>
          {status === "error" ? <Text type="body-compact" color="ink-2">의견을 보내지 못했어요</Text> : null}
        </View>
        <Button
          variant="primary"
          busy={busy}
          disabled={!busy && (rating === "" || !check.ok)}
          onPress={() => rating && check.ok && send(rating, check.content)}
        >
          보내기
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[16] },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space[8] },
  // 자리가 좁으면 넘치지 않고 꺾인다
  failure: { flexShrink: 1 },
});
