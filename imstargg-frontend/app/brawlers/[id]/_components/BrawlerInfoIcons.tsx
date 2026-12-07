import Image from "next/image";
import { BookOpen } from "lucide-react";
import type { ReactNode } from "react";
import InfoPopover from "@/components/primitives/InfoPopover";
import type { BrawlerInfo, InfoFigure, InfoSkill } from "@/domains/brawler/info";
import { BrawlerInfoSentence, InfoLevel } from "./BrawlerInfoSentence";

// 전역 button 규칙이 버튼의 배경·테두리·여백을 지우므로 원은 버튼 안의 span 에 그린다
const ICON_BUTTON =
  "block rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";
const ICON_CIRCLE = "grid size-7 place-items-center rounded-full bg-[#14161B]";
const ICON_IMAGE = "size-4 object-contain";

/** 브롤러 이름 아래의 아이콘 줄. 그릴 것이 없는 버튼은 두지 않는다. */
export function BrawlerInfoIcons({ info }: { info: BrawlerInfo }) {
  const { level, description, attack } = info;
  const superSkill = info.super;
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
      {description && (
        <InfoPopover
          label="브롤러 설명"
          triggerClassName={ICON_BUTTON}
          trigger={
            <span className={ICON_CIRCLE}>
              <BookOpen className="size-4 text-white" aria-hidden />
            </span>
          }
        >
          <InfoPanel level={description.hasValue ? level : null}>
            <BrawlerInfoSentence sentence={description} />
          </InfoPanel>
        </InfoPopover>
      )}
      <InfoPopover
        label="체력"
        triggerClassName={ICON_BUTTON}
        trigger={
          <span className={ICON_CIRCLE}>
            <Image
              src="/assets/icon_info_health.png"
              alt=""
              width={67}
              height={59}
              unoptimized
              className={ICON_IMAGE}
            />
          </span>
        }
      >
        <InfoPanel level={level}>
          <Figures
            figures={[
              { name: "체력", value: info.health },
              { name: "이동 속도", value: info.movementSpeed },
            ]}
          />
        </InfoPanel>
      </InfoPopover>
      {attack && (
        <InfoPopover
          label="일반 공격"
          triggerClassName={ICON_BUTTON}
          trigger={
            <span className={ICON_CIRCLE}>
              <Image
                src="/assets/icon_info_attack.png"
                alt=""
                width={83}
                height={67}
                unoptimized
                className={ICON_IMAGE}
              />
            </span>
          }
        >
          <SkillPanel skill={attack} level={level} />
        </InfoPopover>
      )}
      {superSkill && (
        <InfoPopover
          label="특수 공격"
          triggerClassName={ICON_BUTTON}
          trigger={
            <span className={ICON_CIRCLE}>
              <Image
                src="/assets/icon_info_super.png"
                alt=""
                width={66}
                height={66}
                unoptimized
                className={ICON_IMAGE}
              />
            </span>
          }
        >
          <SkillPanel skill={superSkill} level={level} />
        </InfoPopover>
      )}
    </div>
  );
}

/** 수치 줄이 있거나 문장에 빈칸이 있으면 레벨에 따라 달라지는 수가 있는 창이다. */
function SkillPanel({ skill, level }: { skill: InfoSkill; level: number }) {
  const hasNumber = skill.figures.length > 0 || skill.description?.hasValue === true;
  return (
    <InfoPanel level={hasNumber ? level : null} name={skill.name}>
      {skill.description && <BrawlerInfoSentence sentence={skill.description} />}
      {skill.figures.length > 0 && <Figures figures={skill.figures} />}
    </InfoPanel>
  );
}

/** 창 안의 내용. 이름과 레벨이 머리 줄에 온다. */
export function InfoPanel({
  level,
  name,
  children,
}: {
  level: number | null;
  name?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      {(name !== undefined || level !== null) && (
        <div className="flex items-start gap-3">
          {name !== undefined && <p className="font-bold">{name}</p>}
          {level !== null && <InfoLevel level={level} />}
        </div>
      )}
      {children}
    </div>
  );
}

function Figures({ figures }: { figures: InfoFigure[] }) {
  return (
    <div className="flex flex-col gap-1">
      {figures.map((figure, index) => (
        <div key={index} className="flex items-baseline justify-between gap-4">
          <span className="text-muted-foreground">{figure.name}</span>
          <span className="font-num font-bold tabular-nums text-foreground">{figure.value}</span>
        </div>
      ))}
    </div>
  );
}
