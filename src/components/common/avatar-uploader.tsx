import { useEffect, useRef, useState } from "react";
import { Loader2, Upload, Trash2, User as UserIcon } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  clearMyAvatar,
  getAvatarSignedUrl,
  setMyAvatar,
} from "@/lib/profile.functions";
import { compressImage } from "@/lib/image-compress";
import { qk } from "@/lib/query-keys";
import { useAuth } from "@/hooks/use-auth";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB source; we compress before upload.

interface AvatarUploaderProps {
  avatarPath: string | null;
  fallbackText?: string;
}

export function AvatarUploader({ avatarPath, fallbackText }: AvatarUploaderProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const { data: signed } = useQuery({
    queryKey: qk.avatar(avatarPath),
    queryFn: () => getAvatarSignedUrl({ data: { path: avatarPath } }),
    enabled: !!avatarPath,
    staleTime: 30 * 60_000,
  });

  useEffect(() => {
    // preload
    if (avatarPath && !signed?.url) return;
  }, [avatarPath, signed]);

  const setAvatar = useMutation({
    mutationFn: (path: string) => setMyAvatar({ data: { path } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.me });
      qc.invalidateQueries({ queryKey: ["avatar"] });
      toast.success("Avatar updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const clear = useMutation({
    mutationFn: () => clearMyAvatar(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.me });
      qc.invalidateQueries({ queryKey: ["avatar"] });
      toast.success("Avatar removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function handleFile(file: File) {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Image is larger than 5 MB");
      return;
    }
    setBusy(true);
    // Compress client-side to ~512px WebP for fast, consistent avatars.
    let upload = file;
    try {
      upload = await compressImage(file, { maxDim: 512, quality: 0.82 });
    } catch {
      /* fall back to original */
    }
    const ext = upload.name.split(".").pop() ?? "webp";
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    let uploaded = false;
    try {
      // Upload with retry (transient network / iOS PWA hiccups).
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { error } = await supabase.storage.from("avatars").upload(path, upload, {
          cacheControl: "31536000",
          upsert: false,
          contentType: upload.type,
        });
        if (!error) {
          uploaded = true;
          lastErr = null;
          break;
        }
        lastErr = error;
        // Small backoff before retrying.
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
      if (!uploaded) throw lastErr instanceof Error ? lastErr : new Error("Upload failed");

      // Commit DB pointer. Server verifies the object exists and rolls back on failure.
      await setAvatar.mutateAsync(path);
    } catch (e) {
      // If DB commit failed but the file was uploaded, remove the orphan.
      if (uploaded) {
        await supabase.storage.from("avatars").remove([path]).catch(() => {});
      }
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar className="h-20 w-20 aspect-square shrink-0 overflow-hidden border border-border">
        {signed?.url ? (
          <AvatarImage
            src={signed.url}
            alt="Avatar"
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : null}
        <AvatarFallback>
          {fallbackText ? (
            fallbackText.slice(0, 2).toUpperCase()
          ) : (
            <UserIcon className="h-8 w-8" />
          )}
        </AvatarFallback>
      </Avatar>

      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            {avatarPath ? "Replace" : "Upload"}
          </Button>
          {avatarPath && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => clear.mutate()}
              disabled={clear.isPending}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPG or WebP. Auto-compressed on upload.</p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />
    </div>
  );
}
