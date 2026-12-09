import { useId, type ComponentPropsWithoutRef, type ReactNode, type Ref } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";

type HeadingLevel = 2 | 3;

function Title({
  level,
  id,
  headingRef,
  children,
}: {
  level: HeadingLevel;
  id?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <Heading id={id} ref={headingRef} className="isg-card__title">
      {children}
    </Heading>
  );
}

export type CardProps = Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  title: ReactNode;
  /** README 는 h3. 보드처럼 쪽 제목 바로 아래면 2. */
  headingLevel?: HeadingLevel;
  /** 머리 오른쪽 하나: 글자 링크("더 보기") 또는 그 카드만 좁히는 셀렉트. */
  action?: ReactNode;
  /** 몸통 감싸개(`isg-card__body`) 없이 내용을 머리 바로 아래 둔다: 표 · 목록을 카드 끝까지 붙일 때. */
  flush?: boolean;
  /** 제목 id. 안의 표가 같은 제목을 이름으로 쓸 때(`aria-labelledby`) 넘긴다. 없으면 만든다. */
  titleId?: string;
  /** 제목 요소. 화면이 카드 제목으로 포커스를 옮길 자리다(예: 다시 시도가 성공한 뒤). */
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
};

/** P2 정보를 묶는 면(README Card 기본 카드). 제목이 구역 이름이다. */
export function Card({
  title,
  headingLevel = 3,
  action,
  flush,
  titleId: givenId,
  titleRef,
  children,
  className,
  ...rest
}: CardProps) {
  const ownId = useId();
  const titleId = givenId ?? ownId;
  return (
    <section aria-labelledby={titleId} {...rest} className={clsx("isg-card", className)}>
      <header className="isg-card__head">
        <Title level={headingLevel} id={titleId} headingRef={titleRef}>
          {title}
        </Title>
        {action}
      </header>
      {flush ? children : <div className="isg-card__body">{children}</div>}
    </section>
  );
}

export type FoldCardProps = Omit<ComponentPropsWithoutRef<"details">, "title" | "open"> & {
  title: ReactNode;
  headingLevel?: HeadingLevel;
  defaultOpen?: boolean;
  /** 머리(summary, 제목 줄). 화면이 카드 제목으로 포커스를 옮길 자리다(예: 다시 시도가 성공한 뒤). */
  summaryRef?: Ref<HTMLElement>;
  children: ReactNode;
};

/** P3 접는 카드: details · summary 라 상태가 없다. */
export function FoldCard({ title, headingLevel = 3, defaultOpen, summaryRef, children, className, ...rest }: FoldCardProps) {
  return (
    <details {...rest} open={defaultOpen} className={clsx("isg-card", "isg-card--fold", className)}>
      <summary ref={summaryRef} className="isg-card__head">
        <Title level={headingLevel}>{title}</Title>
        <ChevronDown className="isg-icon" aria-hidden="true" />
      </summary>
      <div className="isg-card__body">{children}</div>
    </details>
  );
}
