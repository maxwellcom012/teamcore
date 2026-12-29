import type { ProxyJob, ProxyOutput, ProxySource, ProxyStorage, ProxyTransport } from '../../core/proxy/model';
import { runningInTauri } from '../shell/tauri-shell';
export function createNativeProxyTransport(): ProxyTransport {
  const invoke = async <T>(command: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(command, args);
  return {
    available: runningInTauri(),
    defaultBase: async () => (await import('@tauri-apps/api/path')).appCacheDir(),
    storage: base => invoke<ProxyStorage>('proxy_storage', { base }),
    recover: base => invoke<void>('proxy_recover', { base }),
    completed: (base, id) => invoke<ProxyOutput | null>('proxy_completed', { base, id }),
    inspect: path => invoke<ProxySource>('proxy_inspect', { path }),
    async generate(job: ProxyJob, progress) {
      const { Channel, invoke } = await import('@tauri-apps/api/core');
      const channel = new Channel<{ fraction: number; bytes: number }>(); channel.onmessage = value => progress(value.fraction);
      return invoke<ProxyOutput>('proxy_generate', { id: job.id, inputPath: job.originalPath, base: job.cacheBase, settings: job.settings, onProgress: channel });
    },
    cancel: id => invoke<void>('proxy_cancel', { id }),
    delete: (base, path) => invoke<void>('proxy_delete', { base, path }),
    url: async path => (await import('@tauri-apps/api/core')).convertFileSrc(path),
  };
}
