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
  ? { [F in keyof z.input<Req>]: FieldProps }
  : never;

export type ActionFields<M> = {
  [K in keyof M]: M[K] extends { request: infer R } ? FieldsFor<R> : never;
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
