import { Link } from "@tanstack/react-router";

/** Shown when a match id no longer exists (deleted, or a stale link). */
export function MatchNotFound() {
  return (
    <div className="p-6 text-sm text-muted-foreground">
      This match could not be found. It may have been deleted, or the link is incorrect.{" "}
      <Link to="/matches" className="text-primary underline">
        Back to matches
      </Link>
    </div>
  );
}
