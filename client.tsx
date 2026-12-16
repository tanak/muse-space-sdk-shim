// Local stand-in for "@hatch/space-sdk/client".
// createActionClient POSTs to ./actions exactly like the real client,
// and the ApiRequest/ApiResponse helpers preserve zod input/output
// types, so client code typechecks the same way outside Muse.
import { QueryClient } from "@tanstack/react-query";
import type { z } from "zod";

type AnyActions = Record<
  string,
  {
    request: z.ZodTypeAny;
    response: z.ZodTypeAny;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  }
>;

export type ActionClient<A extends AnyActions> = {
  [K in keyof A]: (
    args: z.input<A[K]["request"]>,
  ) => Promise<z.output<A[K]["response"]>>;
};

export type ApiRequest<C, K extends keyof C> = C[K] extends (
  args: infer R,
) => unknown
  ? R
  : never;

export type ApiResponse<C, K extends keyof C> = C[K] extends (
  args: never,
) => Promise<infer R>
  ? R
  : never;

export function createActionClient<A extends AnyActions>(): ActionClient<A> {
  return new Proxy({} as ActionClient<A>, {
    get(_target, action: string) {
      return async (args: unknown) => {
        const res = await fetch("./actions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action, args }),
        });
        const body: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message =
            body !== null &&
            typeof body === "object" &&
            "error" in body &&
            typeof (body as { error: unknown }).error === "string"
              ? (body as { error: string }).error
              : `HTTP ${res.status}`;
          throw new Error(message);
        }
        return body;
      };
    },
  });
}

export const spaceQueryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: true, staleTime: 30_000 },
  },
});

export function SafeAreaTopScrim({
  backgroundColor,
}: {
  backgroundColor: string;
}) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: "0 0 auto 0",
        height: "env(safe-area-inset-top)",
        background: backgroundColor,
        zIndex: 50,
        pointerEvents: "none",
      }}
    />
  );
}
