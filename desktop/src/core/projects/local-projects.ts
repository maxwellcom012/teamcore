import type { KeyValueStore } from "../../services/video/media-index";

export interface LocalProject { version: 1; id: string; name: string; updatedAt: string; legacy: boolean; values: Record<string, string> }
interface ProjectIndex { version: 1; active: string; projects: Array<Pick<LocalProject, "id" | "name" | "updatedAt">> }
/** One complete document per named project. Videos stay at their original local paths. */
export function createLocalProjects(kv: KeyValueStore, userId: string) {
  const root = `projects/${encodeURIComponent(userId)}`;
  let index: ProjectIndex = { version: 1, active: "", projects: [] };
  const documents = new Map<string, LocalProject>();
  let pending = Promise.resolve();
  let loading: Promise<LocalProject> | null = null;
  const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
    const result = pending.catch(() => undefined).then(work);
    pending = result.then(() => undefined, () => undefined);
    return result;
  };
  const path = (id: string) => { if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error("Invalid local project identity."); return `${root}/${id}.json`; };
  const parse = (raw: string | null, id: string): LocalProject | null => {
    if (!raw) return null;
    try {
      const p = JSON.parse(raw) as LocalProject;
      if (p.version !== 1 || p.id !== id || !p.name?.trim() || !p.values || typeof p.values !== "object" || Array.isArray(p.values) || Object.values(p.values).some(v => typeof v !== "string")) return null;
      return p;
    } catch { return null; }
  };
  const readDocument = async (id: string) => {
    const known = documents.get(id); if (known) return known;
    const primary = await kv.read(path(id));
    const p = parse(primary, id) ?? parse(await kv.read(`${path(id)}.backup`), id);
    if (!p) throw new Error("This project's saved document cannot be read. It was not replaced with an empty project.");
    documents.set(id, p); return p;
  };
  const saveIndex = async (next: ProjectIndex) => { await kv.write(`${root}/index.json`, JSON.stringify(next)); index = next; };
  const commit = async (next: LocalProject) => {
    const previous = documents.get(next.id);
    if (previous) await kv.write(`${path(next.id)}.backup`, JSON.stringify(previous));
    await kv.write(path(next.id), JSON.stringify(next));
    documents.set(next.id, next);
  };
  const uniqueName = (name: string, id?: string) => {
    const clean = name.trim();
    if (!clean || clean.length > 120) throw new Error("Enter a project name of 1–120 characters.");
    if (index.projects.some(p => p.id !== id && p.name.toLowerCase() === clean.toLowerCase())) throw new Error("A project already uses that name. Choose a different name.");
    return clean;
  };
  const api = {
    async load(): Promise<LocalProject> {
      return loading ??= enqueue(async () => {
      const raw = await kv.read(`${root}/index.json`);
      if (raw) {
        const parsed = JSON.parse(raw) as ProjectIndex;
        if (parsed.version !== 1 || !Array.isArray(parsed.projects) || !parsed.projects.some(p => p.id === parsed.active)) throw new Error("The local project list cannot be read.");
        index = parsed; return readDocument(index.active);
      }
      const initial: LocalProject = { version: 1, id: "legacy", name: "Recovered workspace", updatedAt: new Date().toISOString(), legacy: true, values: {} };
      await commit(initial); await saveIndex({ version: 1, active: initial.id, projects: [{ id: initial.id, name: initial.name, updatedAt: initial.updatedAt }] });
      return initial;
      });
    },
    list: () => [...index.projects],
    async open(id: string): Promise<LocalProject> { return enqueue(async () => {
      if (!index.projects.some(p => p.id === id)) throw new Error("This project is not in the saved project list.");
      const p = await readDocument(id); await saveIndex({ ...index, active: id }); return p;
    }); },
    async create(name: string, copyFrom?: string): Promise<LocalProject> { return enqueue(async () => {
      const clean = uniqueName(name);
      const previous = copyFrom ? await readDocument(copyFrom) : null;
      const p: LocalProject = { version: 1, id: crypto.randomUUID(), name: clean, updatedAt: new Date().toISOString(), legacy: previous?.legacy ?? false, values: { ...previous?.values } };
      await commit(p); await saveIndex({ ...index, active: p.id, projects: [...index.projects, { id: p.id, name: p.name, updatedAt: p.updatedAt }] }); return p;
    }); },
    async rename(id: string, name: string): Promise<LocalProject> { return enqueue(async () => {
      const p = { ...await readDocument(id), name: uniqueName(name, id), updatedAt: new Date().toISOString() };
      await commit(p); await saveIndex({ ...index, projects: index.projects.map(old => old.id === id ? { id, name: p.name, updatedAt: p.updatedAt } : old) }); return p;
    }); },
    scoped(id: string): KeyValueStore {
      const owned = (key: string) => /^(scenes|library|project|timeline|sequences|tagging|workspace)\//.test(key);
      return {
        async read(key) {
          if (!owned(key)) return kv.read(key);
          await pending;
          const p = await readDocument(id);
          if (p.values[key] != null) return p.values[key]!;
          if (!p.legacy) return null;
          const raw = await kv.read(key);
          if (raw != null) documents.set(id, { ...(documents.get(id) ?? p), values: { ...(documents.get(id) ?? p).values, [key]: raw } });
          return raw;
        },
        async write(key, value) {
          if (!owned(key)) return kv.write(key, value);
          return enqueue(async () => { const p = await readDocument(id); await commit({ ...p, updatedAt: new Date().toISOString(), values: { ...p.values, [key]: value } }); });
        },
      };
    },
  };
  return api;
}