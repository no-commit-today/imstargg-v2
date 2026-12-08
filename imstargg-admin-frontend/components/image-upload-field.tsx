"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { failureMessage } from "@/lib/api";

interface ImageUploadFieldProps {
  currentImageUrl: string | null | undefined;
  onUpload: (file: File) => Promise<void>;
  onUploaded?: () => void;
  emptyText?: string;
  successMessage?: string;
  previewClassName?: string;
}

export function ImageUploadField({
  currentImageUrl,
  onUpload,
  onUploaded,
  emptyText = "이미지 없음",
  successMessage = "이미지가 업로드되었습니다.",
  previewClassName = "max-h-32",
}: ImageUploadFieldProps) {
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  // 렌더 중 파생 + 바뀌거나 사라질 때 revoke 로 blob 누수 방지(PendingImageInput 과 같은 방식).
  const previewUrl = useMemo(() => (pendingFile ? URL.createObjectURL(pendingFile) : null), [pendingFile]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setPendingFile(file);
  };

  const resetPending = () => {
    setPendingFile(null);
    setInputKey((k) => k + 1);
  };

  const handleSave = async () => {
    if (!pendingFile) return;
    setUploading(true);
    try {
      await onUpload(pendingFile);
      toast.success(successMessage);
      resetPending();
      onUploaded?.();
    } catch (e) {
      toast.error(failureMessage(e, "업로드에 실패했습니다."));
    } finally {
      setUploading(false);
    }
  };

  const displayUrl = previewUrl ?? currentImageUrl;

  return (
    <div className="space-y-2">
      {displayUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={displayUrl} alt="" className={previewClassName} />
      ) : (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      )}
      {pendingFile && (
        <p className="text-xs text-muted-foreground">선택됨: {pendingFile.name}</p>
      )}
      <Input key={inputKey} type="file" accept="image/*" onChange={handleSelect} />
      {pendingFile && (
        <div className="flex gap-2">
          <Button size="sm" onClick={handleSave} disabled={uploading}>
            {uploading ? "저장 중..." : "이미지 저장"}
          </Button>
          <Button size="sm" variant="outline" onClick={resetPending} disabled={uploading}>
            취소
          </Button>
        </div>
      )}
    </div>
  );
}
