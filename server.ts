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

export interface Ctx {
  db<S extends Record<string, unknown>>(): BunSQLiteDatabase<S>;
  blobs: BlobStore;
  invalidateQueries(): void;
  executePrivileged<C extends PrivilegedContract>(
    contract: C,
    args: z.input<C["request"]>,
  ): Promise<z.output<C["response"]>>;
  agent: {
    spawnTask(
      prompt: string,
      opts?: { dedupeKey?: string; expectsAction?: string },
    ): Promise<{ ok: boolean; [key: string]: unknown }>;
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
  };
}

export type SpaceDb<S extends Record<string, unknown>> = BunSQLiteDatabase<S>;
