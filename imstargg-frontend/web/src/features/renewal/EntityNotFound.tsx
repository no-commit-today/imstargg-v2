"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button, ButtonLink, SearchField, StateView } from "@/ds/components";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { isRenewalActive, type RenewalType } from "@/domains/renewal/model";
import { useRenewal } from "@/domains/renewal/queries";
import { routes } from "@/lib/routes";
import { isValidTag } from "@/lib/tag";
import { isListOpen, takeListOpen } from "@/features/renewal/listOpen";

export interface EntityNotFoundProps {
  type: RenewalType;
  tag: string;
  /** 서버가 먼저 읽은 갱신 상태(응답 그대로, 404 는 null). */
  initial: RenewalResponse | null;
  /** 버튼 줄 아래 한 줄. '태그 찾는 법' 은 다른 기능이라 화면이 끼워 넣는다. */
  footer?: ReactNode;
}

const NAME = { player: "플레이어", club: "클럽" } as const;

const homeLink = (
  <ButtonLink variant="secondary" href={routes.home()}>
    홈으로
  </ButtonLink>
);

/**
 * 플레이어 · 클럽이 아직 우리 DB 에 없을 때의 쪽 전체 상태(보드 PlayerNotFound*).
 * 불러오기 → 진행 중 → 완료되면 서버 화면을 다시 그려 상세가 된다. 게임에 없음(NOT_FOUND)으로 끝나면 '게임에 없는 태그'다.
 * 목록에서 눌러 왔으면(listOpen) [불러오기] 를 누른 상태로 시작한다.
 * 태그가 게임 태그 꼴이 아니면(주소로 들어온 `abc!` · `#PO0L`) 처음부터 '게임에 없는 태그'다: 갱신 상태를 부르지 않고
 * [불러오기] 도 두지 않는다(갱신 훅을 쓰지 않는 자리로 먼저 가른다).
 */
export function EntityNotFound(props: EntityNotFoundProps) {
  if (!isValidTag(props.tag)) {
    return (
      <StateView type={`${props.type}-missing`} footer={props.footer} actions={homeLink}>
        <MissingSearch type={props.type} tag={props.tag} />
      </StateView>
    );
  }
  return <RenewableNotFound {...props} />;
}

function RenewableNotFound({ type, tag, initial, footer }: EntityNotFoundProps) {
  const router = useRouter();
  const { state, trigger, triggered, triggering, triggerFailed } = useRenewal(type, tag, {
    initial,
    onCompleted: () => router.refresh(),
  });
  // 끝난 결과(COMPLETED · NOT_FOUND)는 이 화면에서 갱신이 진행 중(running · delayed)인 것을 본 뒤에만 그 결과로 읽는다.
  // 완료는 router.refresh 가 상세를 가져올 때까지 '불러오는 중' 이고, 없음은 '게임에 없는 태그'다. 처음부터 끝나 있던 것은
  // 옛 기록이라 다시 불러올 수 있게 ready 로 둔다. 누른 것만으로는 세지 않는다: 요청이 실패했을 때 옛 결과를 새 결과로 읽게 된다.
  const [sawActive, setSawActive] = useState(false);
  if (!sawActive && isRenewalActive(state)) setSawActive(true);
  // 목록에서 눌러 왔으면 뜨자마자 한 번 요청한다. 이미 진행 중이면 요청하지 않고 그 갱신을 기다린다.
  // 요청이 나가기 전의 첫 그림도 '불러오는 중' 이다: [불러오기] 나 전에 실패한 요청의 화면이 번쩍이지 않게 한다.
  const [autoStart] = useState(() => isListOpen(type, tag) && state.type !== "running");
  useEffect(() => {
    if (takeListOpen(type, tag) && autoStart) trigger();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 뜰 때 한 번만 본다. 표시는 읽으면 지워진다
  }, []);
  const name = NAME[type];
  const home = homeLink;

  if (state.type === "notFound" && sawActive && !triggering) {
    return (
      <StateView type={`${type}-missing`} footer={footer} actions={home}>
        <MissingSearch type={type} tag={tag} />
      </StateView>
    );
  }

  const busy = (autoStart && !triggered) || triggering || state.type === "running" || (state.type === "completed" && sawActive);
  if (!busy && (triggerFailed || state.type === "failed")) {
    return (
      <StateView
        type={`${type}-load-failed`}
        tag={tag}
        footer={footer}
        actions={
          <>
            <Button variant="primary" icon={RefreshCw} onClick={trigger}>
              다시 시도
            </Button>
            {home}
          </>
        }
      />
    );
  }

  if (busy || state.type === "delayed") {
    return (
      <StateView
        type={`${type}-loading`}
        tag={tag}
        footer={footer}
        actions={
          <>
            {state.type === "delayed" && !busy ? (
              <Button variant="primary" icon={RefreshCw} onClick={trigger}>
                다시 시도
              </Button>
            ) : (
              <Button variant="primary" icon={LoaderCircle} busy>
                불러오는 중…
              </Button>
            )}
            {home}
          </>
        }
      />
    );
  }

  return (
    <StateView
      type={`${type}-not-loaded`}
      tag={tag}
      footer={footer}
      actions={
        <>
          <Button variant="primary" icon={RefreshCw} aria-label={`${tag} ${name} 불러오기`} onClick={trigger}>
            불러오기
          </Button>
          {home}
        </>
      }
    />
  );
}

/** 게임에 없는 태그: 태그를 채운 검색 칸 + [다시 검색] 링크. */
function MissingSearch({ type, tag }: { type: RenewalType; tag: string }) {
  const router = useRouter();
  const [value, setValue] = useState(tag);
  return (
    <form
      className="isg-state__search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(routes.search(value));
      }}
    >
      <SearchField
        value={value}
        onValueChange={setValue}
        label={`${NAME[type]} 태그`}
        placeholder={`${NAME[type]} 태그`}
        clearable={false}
      />
      <ButtonLink variant="primary" href={routes.search(value)}>
        다시 검색
      </ButtonLink>
    </form>
  );
}
