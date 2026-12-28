// Local stand-in for "@hatch/space-sdk/fields".
//
// The real actionFields is a Bun macro that expands zod schemas into
// form-field props at build time. This shim only preserves the types:
// each action maps to one props object per request field, spreadable
// onto inputs. At runtime every field resolves to empty props, so
// locally-built forms lose their generated attributes (name, defaults)
// but still render and typecheck.
import type { z } from "zod";

export type FieldProps = Record<string, string>;

type FieldsFor<Req> = Req extends z.ZodTypeAny
  ? { [F in keyof z.input<Req>]: PropsFor<z.input<Req>[F]> }
  : never;

// The real macro expands nested objects and array element fields too
// (e.g. FIELDS.upsertDailyUsage.entries.kwh for an `entries` array).
type PropsFor<T> = T extends ReadonlyArray<infer E>
  ? { [K in keyof NonNullable<E>]: FieldProps }
  : T extends Record<string, unknown>
    ? { [K in keyof T]: PropsFor<T[K]> }
    : FieldProps;

export type ActionFields<M> = {
  [K in keyof M]: M[K] extends { request: infer R }
    ? FieldsFor<R>
    : M[K] extends (args: infer R) => unknown
      ? { [F in keyof R]: PropsFor<R[F]> }
      : never;
};

export function actionFields<M>(): ActionFields<M> {
  // Bun macros must return AST-serializable values, so a Proxy that
  // invents fields on access cannot be used here. The real SDK
  // macro expands fields from the schema types at build time; this
  // shim has no type information at runtime, so it returns an empty
  // object. Accessing FIELDS.<action>.<field> in a locally built
  // bundle therefore yields undefined (spreading it is a no-op, but
  // reading a nested field throws). Typechecking and bundling work;
  // running the locally built client is out of scope for this shim.
  return {} as ActionFields<M>;
}
