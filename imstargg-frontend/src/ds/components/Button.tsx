import type { ComponentPropsWithRef, ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { LoaderCircle, type LucideIcon } from "lucide-react";

type Variant = "primary" | "secondary" | "text" | "icon";

type Common = {
  /** 1024 이상 표 안 · 필터 줄의 36px. 1024 미만은 CSS 가 44px 로 둔다. */
  dense?: boolean;
  /** 글자 앞 lucide 아이콘(20px `isg-icon`, 읽히지 않음). */
  icon?: LucideIcon;
};

/** 글자 버튼은 보이는 글자가 이름이고, 더 자세한 이름이 필요하면 `aria-label` 을 그대로 넘긴다. */
type TextButton = Common & { variant: Exclude<Variant, "icon">; children: ReactNode; label?: never };
/** 아이콘 버튼은 글자 없이 `label` 이 `aria-label` 이 된다. */
type IconButton = Common & {
  variant: "icon";
  icon: LucideIcon;
  label: string;
  children?: never;
  "aria-label"?: never;
};

type NativeButton = Omit<ComponentPropsWithRef<"button">, "children">;

export type ButtonProps = NativeButton &
  (TextButton | IconButton) & {
    /**
     * 진행 중: `aria-busy` · `aria-disabled` 를 달고 누름을 넘기지 않는다. 채움은 그대로, 아이콘만 돈다.
     * 아이콘 없는 버튼은 글자 앞에 `LoaderCircle`(`isg-btn__busy-icon`)이 생긴다. `--delay-busy` 동안은 자리를 차지하지 않다가
     * 나타나 돈다(README Button, 글자는 그대로).
     */
    busy?: boolean;
  };

function classes(variant: Variant, dense: boolean | undefined, className: string | undefined) {
  return clsx("isg-btn", `isg-btn--${variant}`, dense && "isg-btn--dense", className);
}

function Content({ icon: Icon, busyIcon, children }: { icon?: LucideIcon; busyIcon?: boolean; children?: ReactNode }) {
  return (
    <>
      {busyIcon ? (
        <LoaderCircle className="isg-icon isg-btn__busy-icon" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="isg-icon" aria-hidden="true" />
      ) : null}
      {children}
    </>
  );
}

/**
 * 동사 하나로 할 일을 거는 버튼(README Button). 상태 없는 부품이라 서버 컴포넌트에서도 쓴다.
 * 넘긴 onClick 을 그대로 달고(진행 중이면 빼고) 새 함수를 만들지 않는다.
 */
export function Button({
  variant,
  dense,
  icon,
  label,
  busy,
  children,
  className,
  type = "button",
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={classes(variant, dense, className)}
      aria-label={variant === "icon" ? label : rest["aria-label"]}
      aria-busy={busy ? true : undefined}
      aria-disabled={busy ? true : rest["aria-disabled"]}
      onClick={busy ? undefined : onClick}
    >
      <Content icon={icon} busyIcon={busy && !icon}>
        {variant === "icon" ? null : children}
      </Content>
    </button>
  );
}

type NativeLink = Omit<ComponentPropsWithRef<typeof Link>, "children" | "className">;

export type ButtonLinkProps = NativeLink &
  Common & {
    variant: Exclude<Variant, "icon">;
    children: ReactNode;
    className?: string;
  };

/** 이동하는 버튼 모양: `<a class="isg-btn …" href>`. */
export function ButtonLink({ variant, dense, icon, children, className, ...rest }: ButtonLinkProps) {
  return (
    <Link {...rest} className={classes(variant, dense, className)}>
      <Content icon={icon}>{children}</Content>
    </Link>
  );
}
