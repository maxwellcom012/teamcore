// Video proxy authorization — the streaming route must serve registered match
// video only to signed-in staff (any match-analysis/video-library permission)
// or players who participated in that match, and must never take tokens from
// the URL.
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
}));

const adminMock = {
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
  from: vi.fn(),
};
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: adminMock }));

import { Route } from "@/routes/api/public/video-proxy";
import { readableClipUrl } from "@/lib/video-library/clip-cutter";

type Handlers = {
  GET: (args: { request: Request }) => Promise<Response>;
  HEAD: (args: { request: Request }) => Promise<Response>;
};
const handlers = (Route as unknown as { server: { handlers: Handlers } }).server.handlers;

const SRC = "https://video.example.com/match1.mp4";
const proxyUrl = (src = SRC) =>
  `http://localhost/api/public/video-proxy?src=${encodeURIComponent(src)}`;
const authed = (url: string, method = "GET") =>
  new Request(url, { method, headers: { authorization: "Bearer token-1" } });

/** Chainable table mock; terminals resolve to `result`. */
function tableChain(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chain: any = {};
  for (const m of ["select", "eq", "is", "in", "limit"]) chain[m] = () => chain;
  chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  adminMock.auth.getUser.mockResolvedValue({
    data: { user: { id: "user-1" } },
    error: null,
  });
  // Default: source is registered, no staff permission, no participation.
  adminMock.rpc.mockResolvedValue({ data: false, error: null });
  adminMock.from.mockImplementation((table: string) =>
    tableChain(
      table === "match_video_sources"
        ? { data: [{ id: "vs1", match_id: "m1" }], error: null }
        : { data: [], error: null },
    ),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("bytes", {
          status: 206,
          headers: { "content-type": "video/mp4", "content-range": "bytes 0-4/10" },
        }),
    ),
  );
});

describe("video proxy authorization", () => {
  it("rejects requests without a Bearer token", async () => {
    const res = await handlers.GET({ request: new Request(proxyUrl()) });
    expect(res.status).toBe(401);
  });

  it("ignores access_token in the query string", async () => {
    const res = await handlers.GET({
      request: new Request(`${proxyUrl()}&access_token=token-1`),
    });
    expect(res.status).toBe(401);
    expect(adminMock.auth.getUser).not.toHaveBeenCalled();
  });

  it("rejects unregistered source URLs", async () => {
    adminMock.from.mockImplementation(() => tableChain({ data: [], error: null }));
    const res = await handlers.GET({ request: authed(proxyUrl()) });
    expect(res.status).toBe(403);
  });

  it("rejects invalid source URLs", async () => {
    const res = await handlers.GET({ request: authed(proxyUrl("notaurl")) });
    expect(res.status).toBe(400);
  });

  it.each([
    "match_analysis.view",
    "match_analysis.manage",
    "match_analysis.review",
    "match_analysis.tag",
    "video_library.view",
    "video_library.download",
  ])("allows staff holding %s", async (key) => {
    adminMock.rpc.mockImplementation((n: string, args: { _permission_key: string }) =>
      Promise.resolve({ data: n === "has_role" || args._permission_key === key, error: null }),
    );
    const res = await handlers.GET({ request: authed(proxyUrl()) });
    expect(res.status).toBe(206);
  });

  it("allows a player who participated in the match", async () => {
    adminMock.rpc.mockImplementation((n: string) =>
      Promise.resolve({ data: n === "player_match_access", error: null }),
    );
    adminMock.from.mockImplementation((table: string) =>
      tableChain(
        table === "match_video_sources"
          ? { data: [{ id: "vs1", match_id: "m1" }], error: null }
          : { data: [{ id: "p1" }], error: null },
      ),
    );
    const res = await handlers.GET({ request: authed(proxyUrl()) });
    expect(res.status).toBe(206);
  });

  it("denies a player who did not participate in the match", async () => {
    const res = await handlers.GET({ request: authed(proxyUrl()) });
    expect(res.status).toBe(403);
  });
  it("library.view does not bypass player membership", async () => {
    adminMock.rpc.mockImplementation((n: string, args: { _permission_key?: string }) =>
      Promise.resolve({
        data: n === "has_permission" && args._permission_key === "video_library.view",
        error: null,
      }),
    );
    expect((await handlers.GET({ request: authed(proxyUrl()) })).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("denies when the session token is invalid", async () => {
    adminMock.auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error("bad") });
    const res = await handlers.GET({ request: authed(proxyUrl()) });
    expect(res.status).toBe(403);
  });

  it("supports HEAD for authorized callers", async () => {
    adminMock.rpc.mockResolvedValue({ data: true, error: null });
    const res = await handlers.HEAD({ request: authed(proxyUrl(), "HEAD") });
    expect(res.status).toBe(206);
  });

  it("bounds open-ended range requests upstream", async () => {
    adminMock.rpc.mockResolvedValue({ data: true, error: null });
    const req = new Request(proxyUrl(), {
      headers: { authorization: "Bearer token-1", range: "bytes=1000-" },
    });
    await handlers.GET({ request: req });
    const upstreamHeaders = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].headers;
    expect(upstreamHeaders.range).toBe(`bytes=1000-${1000 + 8 * 1024 * 1024 - 1}`);
  });
});

describe("readableClipUrl", () => {
  it("routes remote URLs through the proxy without any token in the URL", () => {
    const url = readableClipUrl(SRC);
    expect(url).toContain("/api/public/video-proxy?src=");
    expect(url).not.toContain("access_token");
  });

  it("leaves local object URLs untouched", () => {
    expect(readableClipUrl("blob:https://app/x")).toBe("blob:https://app/x");
  });
});
