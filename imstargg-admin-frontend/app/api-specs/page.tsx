"use client";

import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { getApiSpecs } from "@/lib/api/brawlstars/api-spec";
import { useLoad } from "@/hooks/use-load";
import { LoadFailed } from "@/components/load-failed";
import { formatKst } from "@/lib/format";

export default function ApiSpecListPage() {
  const { data: specs, failed, reload } = useLoad(getApiSpecs);

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-bold">API 스펙 추적</h2>
      </div>

      <p className="mb-4 text-sm text-neutral-500">
        브롤스타즈 API 스펙(swagger)의 변경 스냅샷 이력입니다. 변경이 감지된 시점에만 새 스냅샷이
        저장됩니다.
      </p>

      {failed && <LoadFailed onRetry={reload} />}
      {!specs && !failed && <p className="text-sm text-neutral-500">로딩 중...</p>}

      {specs && specs.length === 0 && (
        <p className="text-sm text-neutral-500">데이터가 없습니다.</p>
      )}

      {specs && specs.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>수집 시각</TableHead>
              <TableHead>크기</TableHead>
              <TableHead>라인 수</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {specs.map((spec) => (
              <TableRow key={spec.id}>
                <TableCell>{spec.id}</TableCell>
                <TableCell>{formatKst(spec.collectedAt)}</TableCell>
                <TableCell>{(spec.sizeBytes / 1024).toFixed(1)} KB</TableCell>
                <TableCell>{spec.lineCount.toLocaleString()}</TableCell>
                <TableCell>
                  <Link href={`/api-specs/${spec.id}`}>
                    <Button variant="outline" size="sm">
                      상세
                    </Button>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
