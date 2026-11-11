import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Folder, FolderOpen, FolderPlus, Pencil, Trash2, FileText, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { parseBoard, serializeBoard } from "@/lib/tactics-board/model";

export type DeckRow = { id: string; title: string; description: string | null; updated_at: string };
const UNFILED = "__unfiled";
const LS_KEY = "tcboard-folders";
const readFolders = (): string[] => { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; } };
const writeFolders = (f: string[]) => localStorage.setItem(LS_KEY, JSON.stringify([...new Set(f)].sort()));
export const folderOf = (d: DeckRow) => parseBoard(d.description)?.folder?.trim() || "";

export function BoardsManager({ open, onOpenChange, decks, currentId, onOpen, onDeleted, onRenamed }: {
  open: boolean; onOpenChange: (v: boolean) => void; decks: DeckRow[]; currentId: string | null;
  onOpen: (id: string) => void; onDeleted: (id: string) => void; onRenamed: (id: string, title: string, folder: string) => void;
}) {
  const qc = useQueryClient();
  const [local, setLocal] = useState<string[]>([]);
  useEffect(() => { if (open) setLocal(readFolders()); }, [open]);
  const folders = useMemo(() => [...new Set([...local, ...decks.map(folderOf).filter(Boolean)])].sort(), [local, decks]);
  const [active, setActive] = useState<string>("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [newFolder, setNewFolder] = useState("");
  const shown = decks.filter((d) => folderOf(d) === active);
  const refresh = () => qc.invalidateQueries({ queryKey: ["tactics-board", "decks"] });

  const patch = useMutation({
    mutationFn: async (rows: { id: string; title?: string; folder?: string; remove?: boolean }[]) => {
      for (const r of rows) {
        const d = decks.find((x) => x.id === r.id);
        if (!d) continue;
        const upd: { title?: string; description?: string; deleted_at?: string } = {};
        if (r.remove) upd.deleted_at = new Date().toISOString();
        if (r.title !== undefined) upd.title = r.title;
        if (r.folder !== undefined) {
          const doc = parseBoard(d.description);
          if (doc) upd.description = serializeBoard({ ...doc, folder: r.folder || undefined });
        }
        const { data, error } = await supabase.from("tactical_decks").update(upd).eq("id", r.id).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("You don't have permission to change this board");
      }
    },
    onSuccess: refresh,
    onError: (e: Error) => { toast.error(e.message); refresh(); },
  });

  const createFolder = () => {
    const n = newFolder.trim();
    if (!n) return;
    if (folders.includes(n)) return toast.info("That folder already exists");
    const next = [...local, n]; setLocal(next); writeFolders(next); setNewFolder(""); setActive(n);
  };
  const renameFolder = async (from: string, to: string) => {
    to = to.trim();
    if (!to || to === from) return setEditing(null);
    const rows = decks.filter((d) => folderOf(d) === from).map((d) => ({ id: d.id, folder: to }));
    await patch.mutateAsync(rows);
    const next = local.filter((f) => f !== from).concat(to); setLocal(next); writeFolders(next);
    if (active === from) setActive(to);
    rows.forEach((r) => { const d = decks.find((x) => x.id === r.id)!; onRenamed(r.id, d.title, to); });
    setEditing(null); toast.success("Folder renamed");
  };
  const deleteFolder = async (f: string) => {
    const rows = decks.filter((d) => folderOf(d) === f);
    if (rows.length && !confirm(`Delete folder "${f}"? Its ${rows.length} board(s) move to Unfiled.`)) return;
    await patch.mutateAsync(rows.map((d) => ({ id: d.id, folder: "" })));
    const next = local.filter((x) => x !== f); setLocal(next); writeFolders(next);
    if (active === f) setActive("");
  };
  const renameBoard = async (id: string, t: string) => {
    t = t.trim(); setEditing(null);
    if (!t) return;
    await patch.mutateAsync([{ id, title: t }]);
    const d = decks.find((x) => x.id === id); onRenamed(id, t, d ? folderOf(d) : ""); toast.success("Board renamed");
  };
  const moveBoard = async (id: string, f: string) => {
    await patch.mutateAsync([{ id, folder: f }]);
    const d = decks.find((x) => x.id === id); onRenamed(id, d?.title ?? "", f); toast.success(f ? `Moved to ${f}` : "Moved to Unfiled");
  };
  const deleteBoard = async (id: string, t: string) => {
    if (!confirm(`Delete board "${t}"?`)) return;
    await patch.mutateAsync([{ id, remove: true }]);
    onDeleted(id); toast.success("Board deleted");
  };
  const duplicate = async (d: DeckRow) => {
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("tactical_decks").insert({ title: `${d.title} (copy)`, description: d.description, created_by: u.user!.id, is_shared: true });
    if (error) return toast.error(error.message);
    refresh(); toast.success("Board duplicated");
  };

  const FolderRow = ({ name, label, count }: { name: string; label: string; count: number }) => (
    <div className={cn("group flex items-center gap-1 rounded-md px-2 py-1.5", active === name ? "bg-primary/15 text-foreground" : "hover:bg-muted")}>
      {editing === `f:${name}` ? (
        <>
          <Input autoFocus className="h-7" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") renameFolder(name, draft); if (e.key === "Escape") setEditing(null); }} />
          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Confirm" onClick={() => renameFolder(name, draft)}><Check className="h-3.5 w-3.5" /></Button>
        </>
      ) : (
        <>
          <button className="flex flex-1 items-center gap-2 text-left text-sm" onClick={() => setActive(name)}>
            {active === name ? <FolderOpen className="h-4 w-4 text-primary" /> : <Folder className="h-4 w-4 text-muted-foreground" />}
            <span className="truncate">{label}</span><span className="ml-auto text-xs text-muted-foreground">{count}</span>
          </button>
          {name && (
            <span className="flex opacity-0 group-hover:opacity-100 focus-within:opacity-100">
              <Button size="icon" variant="ghost" className="h-6 w-6" aria-label={`Rename folder ${name}`} onClick={() => { setEditing(`f:${name}`); setDraft(name); }}><Pencil className="h-3 w-3" /></Button>
              <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" aria-label={`Delete folder ${name}`} onClick={() => deleteFolder(name)}><Trash2 className="h-3 w-3" /></Button>
            </span>
          )}
        </>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Saved boards</DialogTitle>
          <DialogDescription>Open, rename, move, duplicate or delete boards and organise them into folders.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <div className="space-y-1 border-border/60 md:border-r md:pr-3">
            <FolderRow name="" label="Unfiled" count={decks.filter((d) => !folderOf(d)).length} />
            {folders.map((f) => <FolderRow key={f} name={f} label={f} count={decks.filter((d) => folderOf(d) === f).length} />)}
            <div className="flex gap-1 pt-2">
              <Input className="h-8" placeholder="New folder" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} onKeyDown={(e) => e.key === "Enter" && createFolder()} />
              <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" aria-label="Create folder" onClick={createFolder}><FolderPlus className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="max-h-[55vh] space-y-1.5 overflow-y-auto">
            {shown.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No boards in this folder.</p>}
            {shown.map((d) => (
              <div key={d.id} className={cn("flex flex-wrap items-center gap-2 rounded-lg border border-border/60 p-2", d.id === currentId && "border-primary/60 bg-primary/5")}>
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                {editing === `b:${d.id}` ? (
                  <div className="flex flex-1 items-center gap-1">
                    <Input autoFocus className="h-8" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") renameBoard(d.id, draft); if (e.key === "Escape") setEditing(null); }} />
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Confirm" onClick={() => renameBoard(d.id, draft)}><Check className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Cancel" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
                  </div>
                ) : (
                  <button className="min-w-0 flex-1 text-left" onClick={() => { onOpen(d.id); onOpenChange(false); }}>
                    <div className="truncate text-sm font-medium">{d.title}</div>
                    <div className="text-xs text-muted-foreground">Updated {new Date(d.updated_at).toLocaleDateString()}</div>
                  </button>
                )}
                <Select value={folderOf(d) || UNFILED} onValueChange={(v) => moveBoard(d.id, v === UNFILED ? "" : v)}>
                  <SelectTrigger className="h-8 w-36" aria-label="Move to folder"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNFILED}>Unfiled</SelectItem>
                    {folders.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => { setEditing(`b:${d.id}`); setDraft(d.title); }}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => duplicate(d)}>Duplicate</Button>
                <Button size="sm" variant="ghost" className="h-8 text-destructive" aria-label={`Delete ${d.title}`} onClick={() => deleteBoard(d.id, d.title)}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
