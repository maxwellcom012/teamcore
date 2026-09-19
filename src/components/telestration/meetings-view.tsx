// Tactical meetings: the list of decks, plus the slides inside the deck the
// coach is building. A slide is always a pointer to a moment that was already
// tagged, with the drawing that was saved on it.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { GripVertical, Loader2, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { LoadingRows } from "@/components/common/loading-state";
import { qk } from "@/lib/query-keys";
import {
  createDeck as createDeckFn,
  deleteDeck as deleteDeckFn,
  getDeck as getDeckFn,
  listDecks as listDecksFn,
  removeDeckSlide as removeDeckSlideFn,
  reorderDeckSlides as reorderDeckSlidesFn,
} from "@/lib/telestration.functions";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";

export function MeetingsView() {
  const queryClient = useQueryClient();
  const listDecks = useServerFn(listDecksFn);
  const createDeck = useServerFn(createDeckFn);
  const deleteDeck = useServerFn(deleteDeckFn);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [openDeckId, setOpenDeckId] = useState<string | null>(null);

  const decksQ = useQuery({ queryKey: qk.telestration.decks(), queryFn: () => listDecks() });

  const create = useMutation({
    mutationFn: () => createDeck({ data: { title: title.trim(), description: description.trim() || null } }),
    onSuccess: (deck) => {
      setTitle("");
      setDescription("");
      setOpenDeckId(deck.id);
      void queryClient.invalidateQueries({ queryKey: qk.telestration.all });
      toast.success("Meeting created");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteDeck({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.telestration.all });
      toast.success("Meeting removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">New tactical meeting</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Meeting title (for example: Pressing review)"
            maxLength={120}
          />
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What this meeting covers (optional)"
            className="min-h-[40px]"
            maxLength={400}
          />
          <Button onClick={() => create.mutate()} disabled={!title.trim() || create.isPending}>
            {create.isPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-1 h-4 w-4" />
            )}
            Create
          </Button>
        </CardContent>
      </Card>

      {decksQ.isLoading ? (
        <LoadingRows rows={4} />
      ) : (decksQ.data ?? []).length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No meetings yet. Create one above, then add moments to it from any match clip.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {(decksQ.data ?? []).map((deck) => (
            <Card key={deck.id}>
              <CardContent className="flex flex-wrap items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{deck.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {deck.description || "No description"}
                  </p>
                </div>
                <Badge variant="secondary">{deck.slide_count} moments</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOpenDeckId(openDeckId === deck.id ? null : deck.id)}
                >
                  {openDeckId === deck.id ? "Hide moments" : "Moments"}
                </Button>
                <Button size="sm" asChild>
                  <Link to="/meetings/$id/present" params={{ id: deck.id }}>
                    <Play className="mr-1 h-4 w-4" /> Present
                  </Link>
                </Button>
                {deck.owned && (
                  <Button size="sm" variant="ghost" onClick={() => remove.mutate(deck.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </CardContent>
              {openDeckId === deck.id && <DeckSlides deckId={deck.id} owned={deck.owned} />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function DeckSlides({ deckId, owned }: { deckId: string; owned: boolean }) {
  const queryClient = useQueryClient();
  const getDeck = useServerFn(getDeckFn);
  const removeSlide = useServerFn(removeDeckSlideFn);
  const reorder = useServerFn(reorderDeckSlidesFn);

  const deckQ = useQuery({
    queryKey: qk.telestration.deck(deckId),
    queryFn: () => getDeck({ data: { id: deckId } }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: qk.telestration.all });

  const del = useMutation({
    mutationFn: (id: string) => removeSlide({ data: { id } }),
    onSuccess: () => void invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });

  const move = useMutation({
    mutationFn: (ids: string[]) => reorder({ data: { deck_id: deckId, ids } }),
    onSuccess: () => void invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });

  if (deckQ.isLoading) return <div className="p-3"><LoadingRows rows={3} /></div>;
  const data = deckQ.data;
  if (!data) return null;
  const eventMap = new Map(data.events.map((e) => [e.id, e]));
  const matchMap = new Map(data.matches.map((m) => [m.id, m]));

  if (data.slides.length === 0) {
    return (
      <div className="border-t p-4 text-xs text-muted-foreground">
        No moments in this meeting yet. Open a match clip, draw on it, then add it to this meeting.
      </div>
    );
  }

  const ids = data.slides.map((s) => s.id);

  return (
    <div className="divide-y border-t">
      {data.slides.map((slide, i) => {
        const event = slide.event_id ? eventMap.get(slide.event_id) : undefined;
        const match = slide.match_id ? matchMap.get(slide.match_id) : undefined;
        const label = event ? (EVENT_DEF_MAP[event.event_type]?.label ?? event.event_type) : "Moment";
        return (
          <div key={slide.id} className="flex items-center gap-2 p-3 text-sm">
            <GripVertical className="h-4 w-4 text-muted-foreground" />
            <span className="w-6 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate">
                {slide.title || label}
                {event && (
                  <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                    {String(event.minute ?? 0).padStart(2, "0")}:
                    {String(event.second ?? 0).padStart(2, "0")}
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {match?.opponent_name ? `vs ${match.opponent_name}` : "Match"}
                {slide.note ? ` — ${slide.note}` : ""}
                {slide.annotation_id ? " — drawing attached" : " — no drawing"}
              </p>
            </div>
            {owned && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={i === 0 || move.isPending}
                  onClick={() => {
                    const next = [...ids];
                    [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
                    move.mutate(next);
                  }}
                >
                  Up
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={i === ids.length - 1 || move.isPending}
                  onClick={() => {
                    const next = [...ids];
                    [next[i + 1], next[i]] = [next[i]!, next[i + 1]!];
                    move.mutate(next);
                  }}
                >
                  Down
                </Button>
                <Button size="sm" variant="ghost" onClick={() => del.mutate(slide.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
