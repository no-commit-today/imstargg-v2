import { Button } from "@/components/ui/button";

/** 불러오기 실패. 데이터가 없는 것과 구별되게 보이고 다시 시도할 수 있게 한다. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex items-center gap-3 text-sm text-destructive">
      <p>불러오지 못했습니다. core-admin 이 떠 있는지 확인하세요.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        다시 시도
      </Button>
    </div>
  );
}
