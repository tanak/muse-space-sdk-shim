// Local stand-in for the server entry of @hatch/space-sdk.
//
// Covers the API surface observed in public Muse Space sources:
// defineAction, Ctx (db / blobs / executePrivileged / agent.spawnTask /
// invalidateQueries), and the privileged-contract helpers. Typing is
// real (zod schemas are preserved, db() returns a typed Drizzle
// instance) so `bun run typecheck` outside Muse catches the same
// errors as inside. Runtime implementations beyond db() are stubs
// that throw; this package exists for typechecking and building.
import { z } from "zod";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import type { BatchItem } from "drizzle-orm/batch";
import type { Database } from "bun:sqlite";

export { z };

export interface BlobStore {
  getUrl(key: string): Promise<string>;
  put(
    key: string,
    data: Uint8Array | ArrayBuffer | Blob,
    opts?: { contentType?: string },
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface PrivilegedContract<
  Req extends z.ZodTypeAny = z.ZodTypeAny,
  Res extends z.ZodTypeAny = z.ZodTypeAny,
> {
  request: Req;
  response: Res;
  timeoutMs?: number;
}

// The real Ctx.db returns the runtime's Drizzle database, which also
// exposes batch() (the libsql-style API several Spaces rely on). The
// bun-sqlite driver type has no batch in its typings, so add it here.
export type SpaceDb<
  S extends Record<string, unknown> = Record<string, unknown>,
> = BunSQLiteDatabase<S> & {
  batch(items: ReadonlyArray<BatchItem<"sqlite">>): Promise<unknown>;
};

export interface ViewerOnBehalfOf {
  museId: string;
  role?: string;
}

// Identity of the caller, verified by the host. Absent entirely in
// viewer-less invocations (the owner's own agent / scheduled tasks).
export interface Viewer {
  source: "local" | "peer" | "cloudflare";
  isOwner: boolean;
  museId?: string;
  role?: string;
  onBehalfOf?: ViewerOnBehalfOf;
  delegate?: string;
}

export interface Inference {
  complete<S extends z.ZodTypeAny>(
    input: string | string[],
    opts: { schema: S; timeout_secs?: number },
  ): Promise<z.infer<S>>;
  complete(
    input: string | string[],
    opts?: { timeout_secs?: number },
  ): Promise<string>;
}

export interface Tool {
  web_search(
    query: string,
    opts?: { language_code?: string; [key: string]: unknown },
  ): Promise<{ content: string; [key: string]: unknown }>;
}

export interface Ctx {
  db<
    S extends Record<string, unknown> = Record<string, unknown>,
  >(): SpaceDb<S>;
  blobs: BlobStore;
  viewer?: Viewer;
  slug: string;
  inference: Inference;
  tool: Tool;
  invalidateQueries(): void;
  executePrivileged<C extends PrivilegedContract>(
    contract: C,
    args: z.input<C["request"]>,
  ): Promise<z.output<C["response"]>>;
  agent: {
    spawnTask(
      prompt: string,
      opts?: { dedupeKey?: string; expectsAction?: string },
    ): Promise<
      | { ok: true; [key: string]: unknown }
      | { ok: false; error: string; [key: string]: unknown }
    >;
  };
}

export interface ActionDef<
  Req extends z.ZodTypeAny,
  Res extends z.ZodTypeAny,
> {
  description?: string;
  request: Req;
  response: Res;
  // Privileged contracts this action is allowed to execute via
  // ctx.executePrivileged (observed in public Space sources).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  privileged?: Array<PrivilegedContract<any, any>>;
  handler(ctx: Ctx, args: z.infer<Req>): Promise<z.infer<Res>>;
}

export function defineAction<
  Req extends z.ZodTypeAny,
  Res extends z.ZodTypeAny,
>(def: ActionDef<Req, Res>): ActionDef<Req, Res> {
  return def;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ActionsModule = Record<string, ActionDef<any, any>>;

export function definePrivilegedContracts<
  C extends Record<string, PrivilegedContract<any, any>>,
>(contracts: C): C {
  return contracts;
}

type PrivilegedHandlers<C> = {
  [K in keyof C]: C[K] extends PrivilegedContract<infer Req, infer Res>
    ? (args: z.input<Req>) => Promise<z.output<Res>> | z.output<Res>
    : never;
};

export interface PrivilegedHandlersResult<C> {
  entries: Array<{
    contract: C[keyof C];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handler: (args: any) => Promise<any>;
  }>;
}

export function definePrivilegedHandlers<
  C extends Record<string, PrivilegedContract<any, any>>,
>(
  contracts: C,
  handlers: PrivilegedHandlers<C>,
): PrivilegedHandlersResult<C> {
  const byName = handlers as Record<
    string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ((args: any) => unknown) | undefined
  >;
  return {
    entries: Object.entries(contracts).map(([name, contract]) => {
      const handler = byName[name];
      if (!handler) {
        throw new Error(
          `@hatch/space-sdk shim: no privileged handler for "${name}"`,
        );
      }
      return {
        contract: contract as C[keyof C],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        handler: async (args: any) => handler(args) as unknown,
      };
    }),
  };
}

// --- Background refresh helpers -------------------------------------
// The real SDK tracks long-running refreshes (agent investigations) in
// host-side storage keyed by the caller-supplied key. Only the types
// matter outside Muse; every call throws.

export const refreshStatusSchema = z.object({
  running: z.boolean(),
  late: z.boolean(),
  asOf: z.string().nullable(),
  attemptedAt: z.string().nullable(),
  error: z.string().nullable(),
  items: z.record(
    z.string(),
    z.object({
      asOf: z.string().nullable(),
      attemptedAt: z.string().nullable().optional(),
      error: z.string().nullable(),
    }),
  ).default({}),
});

export type RefreshStatus = z.infer<typeof refreshStatusSchema>;

function notAvailable(what: string): never {
  throw new Error(
    `@hatch/space-sdk shim: ${what} is not available outside Muse`,
  );
}

export function refreshStatus(
  _ctx: Ctx,
  _key: string,
): Promise<RefreshStatus> {
  return notAvailable("refreshStatus");
}

export function refreshData<T>(
  _ctx: Ctx,
  _key: string,
  _opts: {
    label: string;
    timeoutMs?: number;
    fetch: (signal: AbortSignal) => Promise<T>;
    save: (items: T) => Promise<void> | void;
  },
): Promise<RefreshStatus> {
  return notAvailable("refreshData");
}

export function startBackgroundRefresh(
  _ctx: Ctx,
  _key: string,
  _opts: {
    message: string;
    expectsAction?: string;
    label?: string;
    timeoutMs?: number;
  },
): Promise<RefreshStatus> {
  return notAvailable("startBackgroundRefresh");
}

export function finishBackgroundRefresh<D>(
  _ctx: Ctx,
  _key: string,
  _opts: {
    data: D;
    isEmpty?: (data: D) => boolean;
    label?: string;
    save: (data: D) => Promise<unknown> | unknown;
  },
): Promise<void> {
  return notAvailable("finishBackgroundRefresh");
}

// Minimal runtime context for local experiments. Only db() really
// works; everything that requires the Muse host throws so misuse
// fails loudly instead of silently doing nothing.
export function makeCtx(sqlite: Database): Ctx {
  const db = drizzle(sqlite);
  const unimplemented =
    (what: string) =>
    async (): Promise<never> => {
      throw new Error(
        `@hatch/space-sdk shim: ${what} is not available outside Muse`,
      );
    };
  return {
    db: () => db as never,
    blobs: {
      getUrl: unimplemented("blobs.getUrl"),
      put: unimplemented("blobs.put"),
      delete: unimplemented("blobs.delete"),
    },
    invalidateQueries() {},
    executePrivileged: unimplemented(
      "executePrivileged",
    ) as Ctx["executePrivileged"],
    agent: {
      spawnTask: unimplemented("agent.spawnTask") as Ctx["agent"]["spawnTask"],
    },
    viewer: undefined,
    slug: "local-dev",
    inference: {
      complete: unimplemented("inference.complete") as Ctx["inference"]["complete"],
    },
    tool: {
      web_search: unimplemented("tool.web_search") as Ctx["tool"]["web_search"],
    },
  };
}

export function refreshEach<Item, Data>(
  _ctx: Ctx,
  _key: string,
  _opts: {
    items: Item[];
    itemKey: (item: Item) => string;
    label: string;
    timeoutMs?: number;
    isEmpty?: (data: Data) => boolean;
    fetch: (item: Item, signal: AbortSignal) => Promise<Data>;
    save: (item: Item, data: Data) => Promise<void> | void;
  },
): Promise<RefreshStatus> {
  return notAvailable("refreshEach");
}
