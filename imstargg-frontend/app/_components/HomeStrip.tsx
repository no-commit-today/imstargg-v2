import type { ReactNode } from "react";
import { ButtonLink } from "@/ds/components";

export type HomeStripProps = {
  id: string;
  title: string;
  href: string;
  more: string;
  children: ReactNode;
};

/** 홈의 묶음(DS README HomeStrip): 제목 · 전체 보기 한 줄 아래에 카드 한 벌. */
export function HomeStrip({ id, title, href, more, children }: HomeStripProps) {
  return (
    <section className="isg-strip" aria-labelledby={id}>
      <div className="isg-strip__head">
        <h2 id={id}>{title}</h2>
        <ButtonLink variant="text" href={href}>
          {more}
        </ButtonLink>
      </div>
      {children}
    </section>
  );
}
