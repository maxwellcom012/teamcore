import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudioRuntime } from "../runtime";
import type { StudioSession } from "../core/contracts";
import { createLocalProjects, type LocalProject } from "../core/projects/local-projects";
import { shellKeyValueStore } from "../services/video/media-index";
import { attempt } from "../core/errors";
import { Studio } from "./studio";

/** Project switching remounts the workspace, preventing scene/history bleed between projects. */
export function ProjectStudio({ runtime, session, onSignOut }: { runtime: StudioRuntime; session: StudioSession; onSignOut: () => void }) {
  const projects = useMemo(() => createLocalProjects(shellKeyValueStore(runtime.shell), session.userId), [runtime, session.userId]);
  const [active, setActive] = useState<LocalProject | null>(null);
  const [dialog, setDialog] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = useRef<(() => Promise<boolean>) | null>(null);
  const registerSave = useCallback((handler: (() => Promise<boolean>) | null) => { save.current = handler; }, []);
  useEffect(() => { let live = true; void projects.load().then(p => { if (live) setActive(p); }).catch(e => { if (live) setError(String(e.message)); }); return () => { live = false; }; }, [projects]);
  const scopedRuntime = useMemo(() => {
    if (!active) return runtime;
    const kv = projects.scoped(active.id);
    return { ...runtime, shell: { ...runtime.shell,
      readText: (key: string) => attempt("filesystem", "The saved project could not be read.", () => kv.read(key)),
      writeText: (key: string, value: string) => attempt("filesystem", "The project could not be saved.", async () => { await kv.write(key, value); return key; }),
    } };
  }, [runtime, projects, active?.id]);
  const run = async (action: () => Promise<LocalProject>) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      if (save.current && !await save.current()) throw new Error("The current project could not be saved. Switching was stopped.");
      const p = await action(); setActive(p); setDialog(false);
    } catch (e) { setError(e instanceof Error ? e.message : "The project could not be opened."); }
    finally { setBusy(false); }
  };
  if (!active) return <div className="auth"><div className="card" role="status">{error || "Opening local project…"}</div></div>;
  return <>
    <Studio key={active.id} runtime={scopedRuntime} session={session} onSignOut={onSignOut} onSaveReady={registerSave} projectControl={<button type="button" aria-label="Manage local projects" disabled={busy} onClick={() => { setName(active.name); setError(""); setDialog(true); }}>Projects · {active.name}</button>} />
    {dialog && <div className="studio-confirm-back"><div className="studio-confirm local-project-dialog" role="dialog" aria-modal="true" aria-label="Local projects">
      <h2>Local projects</h2><p>Each project keeps its own videos, graphics, text, pause blocks and clips. Videos remain on this computer.</p>
      <label className="field">Project name<input aria-label="Project name" autoFocus maxLength={120} value={name} disabled={busy} onChange={e => setName(e.target.value)} /></label>
      <div className="row"><button type="button" disabled={busy || !name.trim()} onClick={() => void run(() => projects.rename(active.id, name))}>Rename current project</button><button type="button" disabled={busy || !name.trim()} onClick={() => void run(() => projects.create(name, active.id))}>Save as new project</button><button type="button" disabled={busy || !name.trim()} onClick={() => void run(() => projects.create(name))}>New empty project</button></div>
      <div className="local-project-list" aria-label="Saved projects">{projects.list().map(p => <button type="button" key={p.id} disabled={busy || p.id === active.id} onClick={() => void run(() => projects.open(p.id))}>{p.name}{p.id === active.id ? " · Current" : ""}</button>)}</div>
      {error && <p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={() => setDialog(false)}>Close projects</button>
    </div></div>}
  </>;
}