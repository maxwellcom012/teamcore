import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PlayerPhoto } from "@/components/players/player-photo";
import { supabase } from "@/integrations/supabase/client";
import { clearPlayerPhoto, setPlayerPhoto } from "@/lib/players.functions";
import { compressImage } from "@/lib/image-compress";
import { qk } from "@/lib/query-keys";

const MAX_BYTES = 4 * 1024 * 1024;

export function PlayerPhotoEditor({
  playerId,
  path,
  name,
}: {
  playerId: string;
  path: string | null;
  name?: string;
}) {
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.players.detail(playerId) });
    qc.invalidateQueries({ queryKey: qk.players.all });
  };
  const remove = useMutation({
    mutationFn: () => clearPlayerPhoto({ data: { playerId } }),
    onSuccess: () => {
      refresh();
      toast.success("Photo removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Choose an image file");
    if (file.size > MAX_BYTES) return toast.error("Image is larger than 4 MB");
    setBusy(true);
    try {
      const upload = await compressImage(file, { maxDim: 1024, quality: 0.82 }).catch(() => file);
      const ext = upload.name.split(".").pop() ?? "jpg";
      const p = `${playerId}/photo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("player-photos")
        .upload(p, upload, { upsert: false, contentType: upload.type, cacheControl: "31536000" });
      if (error) throw new Error(error.message);
      await setPlayerPhoto({ data: { playerId, path: p } });
      refresh();
      toast.success("Photo updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-4">
      <PlayerPhoto path={path} fallbackText={name} className="h-24 w-24" />
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
            {path ? "Replace photo" : "Upload photo"}
          </Button>
          {path && (
            <Button type="button" size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2 className="mr-1.5 h-4 w-4" /> Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPG or WebP, up to 4 MB.</p>
      </div>
      <input
        ref={ref}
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
