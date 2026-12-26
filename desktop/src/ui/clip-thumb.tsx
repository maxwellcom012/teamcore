import { useEffect, useState } from "react";
import type { LibraryClip } from "../services/export/clip-library";
import { StudioIcon } from "./studio-icon";

/**
 * Small pictures of clips for the export strip, read from the local video one
 * at a time with a spare player. Nothing is kept on disk.
 */
const pictures = new Map<string, string | null>();
let queue: Promise<unknown> = Promise.resolve();

function grab(url: string, time: number): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let settled = false;
    const done = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(value);
    };
    const timer = setTimeout(() => done(null), 6000);
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.preload = "auto";
    video.onloadedmetadata = () => { video.currentTime = Math.max(0, Math.min(time + 0.04, (video.duration || time) - 0.05)); };
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 192;
        canvas.height = 108;
        canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
        done(canvas.toDataURL("image/jpeg", 0.72));
      } catch { done(null); }
    };
    video.onerror = () => done(null);
    video.src = url;
  });
}

/** A still picture from a local video at one moment; shows a film icon until it is read. */
export function VideoThumb({ url, time, id }: { url: string | null | undefined; time: number; id: string }) {
  const key = `${id}@${time.toFixed(2)}`;
  const [picture, setPicture] = useState<string | null>(pictures.get(key) ?? null);
  useEffect(() => {
    if (!url) { setPicture(null); return; }
    if (pictures.has(key)) { setPicture(pictures.get(key) ?? null); return; }
    let cancelled = false;
    const job = queue.then(() => (pictures.has(key) ? pictures.get(key)! : grab(url, time)));
    queue = job.catch(() => null);
    void job.then((value) => { if (value) pictures.set(key, value); if (!cancelled) setPicture(value); });
    return () => { cancelled = true; };
  }, [key, url, time]);
  return picture ? <img className="clip-thumb" src={picture} alt="" draggable={false} /> : <span className="clip-thumb empty" aria-hidden="true"><StudioIcon name="film" size={16} /></span>;
}

export function ClipThumb({ clip }: { clip: LibraryClip }) {
  const key = `${clip.file.path}@${clip.start.toFixed(2)}`;
  const [picture, setPicture] = useState<string | null>(pictures.get(key) ?? null);
  useEffect(() => {
    if (clip.slide || !clip.file.sourceUrl) return;
    if (pictures.has(key)) { setPicture(pictures.get(key) ?? null); return; }
    let cancelled = false;
    const job = queue.then(() => (pictures.has(key) ? pictures.get(key)! : grab(clip.file.sourceUrl, clip.start)));
    queue = job.catch(() => null);
    void job.then((value) => { pictures.set(key, value); if (!cancelled) setPicture(value); });
    return () => { cancelled = true; };
  }, [key, clip.slide, clip.file.sourceUrl, clip.start]);
  if (clip.slide) return <span className="clip-thumb slide" aria-hidden="true"><b>TC</b><i>{clip.slide.title}</i></span>;
  return picture ? <img className="clip-thumb" src={picture} alt="" draggable={false} /> : <span className="clip-thumb empty" aria-hidden="true"><StudioIcon name="film" size={16} /></span>;
}
