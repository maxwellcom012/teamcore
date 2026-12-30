import type { ProxyJob } from './model';

/** What the media library shows for one video: its file and its proxy, in one word. */
export type MediaStatus = 'missing' | 'processing' | 'queued' | 'ready' | 'outdated' | 'unusable' | 'unchecked' | 'failed' | 'none';
export interface MediaStatusInfo { readonly status: MediaStatus; readonly label: string; readonly progress: number | null; }
export type MediaFilter = 'all' | 'attention' | 'ready' | 'none';
export const MEDIA_FILTER_NAMES: Record<MediaFilter, string> = { all: 'All', attention: 'Attention', ready: 'Proxy ready', none: 'No proxy' };

export function mediaStatus(jobs: readonly ProxyJob[], mediaKey: string, fileMissing: boolean): MediaStatusInfo {
  if (fileMissing) return { status: 'missing', label: 'File missing', progress: null };
  const mine = jobs.filter(job => job.mediaKey === mediaKey);
  const latest = mine[mine.length - 1];
  if (latest?.state === 'Processing') return { status: 'processing', label: `Proxy ${Math.round(latest.progress * 100)}%`, progress: latest.progress };
  if (latest?.state === 'Queued') return { status: 'queued', label: 'Proxy queued', progress: null };
  const completed = [...mine].reverse().find(job => job.state === 'Completed' && job.output);
  if (completed) {
    if (completed.validity === 'valid') return { status: 'ready', label: 'Proxy ready', progress: null };
    if (completed.validity === 'outdated') return { status: 'outdated', label: 'Proxy outdated', progress: null };
    if (completed.validity === 'unknown') return { status: 'unchecked', label: 'Proxy not checked', progress: null };
    return { status: 'unusable', label: completed.validity === 'missing' ? 'Proxy file missing' : 'Proxy incompatible', progress: null };
  }
  if (latest?.state === 'Failed') return { status: 'failed', label: 'Proxy failed', progress: null };
  return { status: 'none', label: 'Original only', progress: null };
}
export function matchesMediaFilter(status: MediaStatus, filter: MediaFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'ready') return status === 'ready';
  if (filter === 'none') return status === 'none';
  return status === 'missing' || status === 'outdated' || status === 'unusable' || status === 'failed';
}
