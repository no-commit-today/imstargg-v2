import type { ReactNode } from "react";
import { ButtonLink } from "@/ds/components";

export type HomeStripProps = {
  id: string;
  title: string;
  /** 제목 바로 뒤의 단추(흐르는 줄의 멈춤 단추). */
  control?: ReactNode;
  href: string;
  more: string;
  children: ReactNode;
};

/** 홈의 묶음(DS README HomeStrip): 제목 · 전체 보기 한 줄 아래에 카드 한 벌. */
export function HomeStrip({ id, title, control, href, more, children }: HomeStripProps) {
  return (
    <section className="isg-strip" aria-labelledby={id}>
      <div className="isg-strip__head">
        <h2 id={id}>{title}</h2>
        {control}
        <ButtonLink variant="text" href={href}>
          {more}
        </ButtonLink>
      </div>
      {children}
    </section>
  );
}
