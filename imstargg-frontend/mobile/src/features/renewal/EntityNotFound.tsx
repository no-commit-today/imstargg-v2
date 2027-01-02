import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { queryKeys } from "@/domains/queryKeys";
import { isRenewalActive, type RenewalType } from "@/domains/renewal/model";
import { useRenewal } from "@/domains/renewal/queries";
import { isListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { routes } from "@/lib/routes";
import { isValidTag } from "@/lib/tag";
import { Button } from "~/ds/Button";
import { SearchField } from "~/ds/SearchField";
import { PageState } from "~/ds/StateView";
import { tagSearchKeys } from "~/queries/search";
import { isRequesting } from "./isRequesting";

const NAMES = { player: "플레이어", club: "클럽" } as const;

/** ready 아직 모으지 않음 · missing 게임에 없는 태그 */
type State = "ready" | "running" | "delayed" | "failed" | "missing";

const BUTTONS = { ready: "불러오기", running: "불러오는 중…", delayed: "다시 시도", failed: "다시 시도" } as const;

type Props = {
  type: RenewalType;
  tag: string;
  /** 맨 아래의 한 줄. '태그 찾는 법' 은 다른 기능이라 화면이 넣는다. */
  footer?: ReactNode;
  /** 사람이 [불러오기]나 [다시 시도]를 누를 때마다. 목록에서 와 저절로 요청할 때는 부르지 않는다. */
  onRequest?: () => void;
};

/**
 * 아직 저장되지 않은 플레이어나 클럽. [불러오기]로 갱신을 요청하고, 끝나면 화면이 프로필을 다시 받아 상세가 된다.
 * 프로필이 `null` 이고 갱신 상태를 받은 뒤에만 붙인다. 저절로 요청할지를 처음 그릴 때의 상태로 정한다.
 */
export function EntityNotFound(props: Props): ReactNode {
  // 태그 꼴이 아니면 갱신 상태도 묻지 않는다
  return isValidTag(props.tag) ? <Renewable {...props} /> : <Page {...props} state="missing" />;
}

function Renewable({ onRequest, ...entity }: Props) {
  const { type, tag } = entity;
  const client = useQueryClient();
  const { state: renewal, trigger, triggered, triggering, triggerFailed } = useRenewal(type, tag);

  // 이 화면에서 진행 중인 것을 본 뒤에 끝난 것만 새 결과다. 누른 것으로 세면 요청이 실패했을 때 옛 결과를 새 결과로 읽는다
  const [sawActive, setSawActive] = useState(false);
  if (!sawActive && isRenewalActive(renewal)) setSawActive(true);

  // 목록에서 왔으면 뜨자마자 한 번 요청한다. 이미 가 있거나 진행 중이면 그것이 끝나기를 기다린다
  const [autoStart] = useState(() => isListOpen(type, tag) && !triggering && renewal.type !== "running");
  const opened = useRef(false);
  useEffect(() => {
    // 효과는 화면으로 돌아올 때도 돈다. 그사이 남은 표시로 또 요청하지 않는다
    if (opened.current) return;
    opened.current = true;
    takeListOpen(type, tag);
    // 표시를 다시 보고 정하지 않는다. 그사이 다른 줄을 눌러 바뀌었으면 요청 없이 '불러오는 중…' 에 갇힌다
    if (autoStart) trigger();
  });

  const finished = renewal.type === "completed" && sawActive;
  useEffect(() => {
    if (!finished) return;
    // 찾았을 때의 0건은 60초 동안 새것이다. 두면 뒤로 간 결과가 방금 불러온 것을 또 불러오라고 한다
    for (const queryKey of tagSearchKeys(type, tag)) void client.invalidateQueries({ queryKey });
    // 거절되거나 답을 잃은 요청은 실패로 5분 남는다. 그래도 불러왔으면 지워, 이어서 뜨는 머리가 '갱신하지 못했어요' 로 시작하지 않게 한다
    const cache = client.getMutationCache();
    for (const failed of cache.findAll({ mutationKey: queryKeys[type].renewal(tag), status: "error" })) cache.remove(failed);
  }, [finished, client, type, tag]);

  const read = (): State => {
    if (renewal.type === "notFound" && sawActive && !triggering) return "missing";
    // 요청이 나가기 전의 첫 그림과, 완료된 뒤 프로필이 올 때까지도 불러오는 중이다
    if ((autoStart && !triggered) || triggering || renewal.type === "running" || finished) return "running";
    if (triggerFailed || renewal.type === "failed") return "failed";
    return renewal.type === "delayed" ? "delayed" : "ready";
  };
  const load = () => {
    if (isRequesting(client, type, tag)) return;
    onRequest?.();
    trigger();
  };
  return <Page {...entity} state={read()} onLoad={load} />;
}

type PageProps = Pick<Props, "type" | "tag" | "footer"> & { state: State; onLoad?: () => void };

/** 모습마다 부품을 따로 두지 않는다. 새로 붙은 제목은 바뀐 것으로 읽히지 않고, 첫 버튼은 읽기 초점을 잃는다. */
function Page({ type, tag, footer, state, onLoad = () => undefined }: PageProps) {
  const router = useRouter();
  const name = NAMES[type];
  const missing = state === "missing";
  const running = state === "running";
  return (
    <PageState
      live
      type={missing ? "missing" : state === "failed" ? "load-failed" : "no-record"}
      title={missing ? `게임에 없는 ${name} 태그예요` : `${name} 기록이 아직 없어요`}
      tag={missing ? undefined : tag}
      search={missing ? <TagSearch label={`${name} 태그`} tag={tag} /> : undefined}
      status={state === "failed" ? "불러오지 못했어요" : undefined}
      actions={
        <>
          {missing ? null : (
            <Button
              variant="primary"
              icon={running ? "loader-circle" : "refresh-cw"}
              busy={running}
              label={state === "ready" ? `${tag} ${name} 불러오기` : undefined}
              onPress={onLoad}
            >
              {BUTTONS[state]}
            </Button>
          )}
          <Button variant="secondary" role="link" onPress={() => router.dismissTo(routes.home())}>홈으로</Button>
        </>
      }
    >
      {footer}
    </PageState>
  );
}

/** 태그를 고쳐 다시 찾는다. */
function TagSearch({ label, tag }: { label: string; tag: string }) {
  const router = useRouter();
  const [value, setValue] = useState(tag);
  const search = (text: string) => {
    Keyboard.dismiss();
    router.navigate(routes.search(text.trim()));
  };
  return (
    <>
      <View style={styles.field}>
        <SearchField label={label} placeholder={label} value={value} onValueChange={setValue} onSubmit={search} clearable={false} />
      </View>
      <Button variant="primary" role="link" onPress={() => search(value)}>다시 검색</Button>
    </>
  );
}

const styles = StyleSheet.create({ field: { flex: 1 } });
