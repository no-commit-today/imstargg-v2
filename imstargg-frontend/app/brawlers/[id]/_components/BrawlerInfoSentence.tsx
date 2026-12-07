import type { InfoSentence } from "@/domains/brawler/info";

/** 게임 문장 그대로 토막을 이어 그린다. 빈칸의 값과 강조 토막은 본문 색의 굵은 글이다. */
export function BrawlerInfoSentence({ sentence }: { sentence: InfoSentence }) {
  return (
    <p className="whitespace-pre-line leading-relaxed">
      {sentence.texts.map((text, index) =>
        text.value || text.emphasis ? (
          <span key={index} className="font-bold text-foreground">
            {text.text}
          </span>
        ) : (
          <span key={index}>{text.text}</span>
        ),
      )}
    </p>
  );
}

/** 창의 오른쪽 위에 두는 문서의 레벨 */
export function InfoLevel({ level }: { level: number }) {
  return (
    <span className="ml-auto shrink-0 font-num text-[11px] font-bold tabular-nums text-muted-foreground">
      Lv.{level}
    </span>
  );
}
