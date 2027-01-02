import { useDesktopGuard } from "./context-menu";
import { useEffect, useState } from "react";
import type { StudioRuntime } from "../runtime";
import type { StudioSession } from "../core/contracts";
import { ErrorBoundary } from "./error-boundary";
import { SignIn } from "./sign-in";
import { ProjectStudio as Studio } from "./project-studio";

/** Keeps every slider's filled part in step with its value, however the value changed. */
function useSliderFill() {
  useEffect(() => {
    const paint = (el: HTMLInputElement) => {
      const min = Number(el.min || 0), max = Number(el.max || 100);
      el.style.setProperty("--fill", `${max > min ? Math.min(100, Math.max(0, ((Number(el.value) - min) / (max - min)) * 100)) : 0}%`);
    };
    const all = (root: ParentNode) => root.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(paint);
    all(document);
    const onInput = (event: Event) => { const el = event.target; if (el instanceof HTMLInputElement && el.type === "range") paint(el); };
    document.addEventListener("input", onInput, true);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") { if (record.target instanceof HTMLInputElement && record.target.type === "range") paint(record.target); }
        else record.addedNodes.forEach((node) => { if (node instanceof HTMLInputElement) { if (node.type === "range") paint(node); } else if (node instanceof HTMLElement) all(node); });
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["value", "min", "max"] });
    return () => { document.removeEventListener("input", onInput, true); observer.disconnect(); };
  }, []);
}

export function App({ runtime }: { runtime: StudioRuntime }) {
  useDesktopGuard();
  useSliderFill();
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
