"use client";

import { useEffect, useState } from "react";
import { ImageThumbnail } from "@/components/image-thumbnail";
import { ImageUploadField } from "@/components/image-upload-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { getBrawlerPrestigeBadges, uploadBrawlerPrestigeBadge } from "@/lib/api";
import type { BrawlerPrestigeBadge } from "@/lib/types";

const tiers = ["우드", "브론즈", "실버", "골드", ...Array.from({ length: 10 }, (_, i) => `P${i + 1}`)];

export function BrawlerPrestigeBadges({ brawlStarsId, readOnly }: { brawlStarsId: number; readOnly: boolean }) {
  const [badges, setBadges] = useState<BrawlerPrestigeBadge[] | "error" | null>(null);
  const [revision, setRevision] = useState(0);
  const [selectedTier, setSelectedTier] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    getBrawlerPrestigeBadges(brawlStarsId).then(
      (rows) => {
        if (!current) return;
        // 교체해도 저장소 주소는 같으므로 관리자 미리보기는 조회 시점의 이미지를 요청한다.
        const timestamp = Date.now();
        setBadges(rows.map((row) => ({
          ...row,
          imageUrl: `${row.imageUrl}${row.imageUrl.includes("?") ? "&" : "?"}v=${timestamp}`,
        })));
      },
      () => { if (current) setBadges("error"); },
    );
    return () => { current = false; };
  }, [brawlStarsId, revision]);

  function reload() {
    setBadges(null);
    setRevision((value) => value + 1);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>프레스티지 배지</CardTitle>
        {readOnly && <CardDescription>삭제된 브롤러의 배지는 조회만 할 수 있습니다.</CardDescription>}
        {Array.isArray(badges) && (
          <CardDescription>등록 {badges.length} / {tiers.length}</CardDescription>
        )}
      </CardHeader>
      <CardContent>
        {badges === null ? (
          <p role="status">배지를 불러오는 중…</p>
        ) : badges === "error" ? (
          <div className="flex items-center gap-3">
            <p role="alert">배지를 불러오지 못했습니다.</p>
            <Button variant="outline" size="sm" onClick={reload}>다시 시도</Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {tiers.map((name, badgeTier) => {
              const badge = badges.find((row) => row.badgeTier === badgeTier);
              const imageUrl = badge?.imageUrl;
              const action = badge ? "교체" : "등록";
              const contents = (
                <>
                  <ImageThumbnail url={imageUrl ?? null} alt="" />
                  <span>{name}</span>
                  <span className="text-xs text-muted-foreground">{badge ? "등록됨" : "미등록"}</span>
                </>
              );
              if (readOnly) {
                return (
                  <div key={badgeTier} className="flex flex-col items-center gap-1.5 rounded-lg border py-2">
                    {contents}
                  </div>
                );
              }
              return (
                <Dialog
                  key={badgeTier}
                  open={selectedTier === badgeTier}
                  onOpenChange={(open) => setSelectedTier(open ? badgeTier : null)}
                >
                  <DialogTrigger render={<Button variant="outline" className="h-auto flex-col py-2" />}>
                    {contents}
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>{name} 배지 {action}</DialogTitle></DialogHeader>
                    <ImageUploadField
                      currentImageUrl={imageUrl}
                      accept="image/png"
                      onUpload={(file) => uploadBrawlerPrestigeBadge(brawlStarsId, badgeTier, file, !!badge)}
                      onUploaded={() => {
                        setSelectedTier(null);
                        reload();
                      }}
                      emptyText="PNG 파일을 선택하세요."
                      successMessage="배지 등록 상태를 다시 불러옵니다."
                      errorMessage="배지를 저장하지 못했습니다. 다시 시도해 주세요."
                      previewClassName="size-24 object-contain"
                    />
                  </DialogContent>
                </Dialog>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
