import { useDesktopGuard } from "./context-menu";
import { useEffect, useState } from "react";
import type { StudioRuntime } from "../runtime";
import type { StudioSession } from "../core/contracts";
import { ErrorBoundary } from "./error-boundary";
import { SignIn } from "./sign-in";
import { Studio } from "./studio";

export function App({ runtime }: { runtime: StudioRuntime }) {
  useDesktopGuard();
  const [session, setSession] = useState<StudioSession | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!runtime.auth.configured()) {
      setChecking(false);
      return;
    }
    void runtime.auth.currentSession().then((result) => {
      if (result.ok) setSession(result.value);
      setChecking(false);
    });
  }, [runtime]);

  if (checking) {
    return (
      <div className="auth">
        <div className="card">Checking your session…</div>
      </div>
    );
  }

  return (
    <ErrorBoundary logger={runtime.logger}>
      {session ? (
        <Studio
          runtime={runtime}
          session={session}
          onSignOut={() => {
            void runtime.auth.signOut();
            setSession(null);
          }}
        />
      ) : (
        <SignIn runtime={runtime} onSignedIn={setSession} />
      )}
    </ErrorBoundary>
  );
}
