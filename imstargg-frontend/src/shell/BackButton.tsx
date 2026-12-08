"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/ds/components";
import { routes } from "@/lib/routes";

/**
 * 상단 바의 뒤로(AppHeader README): 들어온 화면으로 간다(브라우저 뒤로와 같다).
 * 주소로 바로 들어와 앞 화면이 없을 때만 홈이다(시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` 66장 · TopBarMobile 메모).
 */
export function BackButton() {
  const router = useRouter();
  return (
    <Button
      variant="icon"
      icon={ChevronLeft}
      label="뒤로"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(routes.home());
      }}
    />
  );
}
