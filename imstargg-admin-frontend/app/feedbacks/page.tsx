"use client";

import { Suspense, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FeedbackFilters } from "./_components/FeedbackFilters";
import { FeedbackTable } from "./_components/FeedbackTable";
import { getFeedbacks } from "@/lib/api/operation/feedback";
import type { FeedbackRating } from "@/lib/types";
import { useLoad } from "@/hooks/use-load";
import { LoadFailed } from "@/components/load-failed";

const PAGE_SIZE = 20;

export default function FeedbackListPage() {
  return (
    <Suspense>
      <FeedbackListContent />
    </Suspense>
  );
}

function FeedbackListContent() {
  const router = useRouter();
  const params = useSearchParams();

  const rating =
    (params?.get("rating") as FeedbackRating | null) ?? undefined;
  const checkedParam = params?.get("checked") ?? null;
  const checked =
    checkedParam === "true"
      ? true
      : checkedParam === "false"
        ? false
        : undefined;
  const page = Number(params?.get("page") ?? "0");

  const { data, failed, reload } = useLoad(
    useCallback(
      () => getFeedbacks({ rating, checked, page, size: PAGE_SIZE }),
      [rating, checked, page],
    ),
  );

  const goPage = (next: number) => {
    const sp = new URLSearchParams(params?.toString() ?? "");
    sp.set("page", String(next));
    router.replace(`/feedbacks?${sp.toString()}`);
  };

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-bold">피드백</h2>
        <FeedbackFilters />
      </div>

      {failed && <LoadFailed onRetry={reload} />}
      {!data && !failed && <p className="text-sm text-neutral-500">로딩 중...</p>}

      {data && data.totalElements === 0 && (
        <p className="text-sm text-neutral-500">데이터가 없습니다.</p>
      )}

      {data && data.totalElements > 0 && <FeedbackTable data={data} />}

      {data && data.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 0}
            onClick={() => goPage(page - 1)}
          >
            이전
          </Button>
          <span className="text-sm">
            {page + 1} / {data.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page + 1 >= data.totalPages}
            onClick={() => goPage(page + 1)}
          >
            다음
          </Button>
        </div>
      )}
    </>
  );
}
