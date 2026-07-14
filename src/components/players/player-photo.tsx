import { useQuery } from "@tanstack/react-query";
import { User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getPlayerPhotoSignedUrl } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

interface PlayerPhotoProps {
  path: string | null;
  fallbackText?: string;
  className?: string;
}

export function PlayerPhoto({ path, fallbackText, className }: PlayerPhotoProps) {
  const { data } = useQuery({
    queryKey: qk.players.photo(path),
    queryFn: () => getPlayerPhotoSignedUrl({ data: { path } }),
    enabled: !!path,
    staleTime: 30 * 60_000,
  });

  return (
    <Avatar
      className={cn(
        "h-10 w-10 aspect-square shrink-0 overflow-hidden border border-border",
        className,
      )}
    >
      {data?.url ? (
        <AvatarImage
          src={data.url}
          alt={fallbackText ?? "Player"}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : null}
      <AvatarFallback>
        {fallbackText ? (
          fallbackText.slice(0, 2).toUpperCase()
        ) : (
          <User className="h-4 w-4" />
        )}
      </AvatarFallback>
    </Avatar>
  );
}
