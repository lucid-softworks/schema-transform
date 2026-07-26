import {
  createSchema,
  parseFailure,
  parseSuccess,
  schemaIssue,
  type Schema,
} from "@lucid-softworks/schema-core";

export type RefineOptions = Readonly<{
  code?: string;
  message: string;
}>;

/** Adds a synchronous predicate after a schema has parsed its input. */
export function refineSchema<TOutput, TNarrowed extends TOutput>(
  schema: Schema<unknown, TOutput>,
  predicate: (value: TOutput) => value is TNarrowed,
  options: RefineOptions,
): Schema<unknown, TNarrowed>;
export function refineSchema<TOutput>(
  schema: Schema<unknown, TOutput>,
  predicate: (value: TOutput) => boolean,
  options: RefineOptions,
): Schema<unknown, TOutput>;
export function refineSchema<TOutput>(
  schema: Schema<unknown, TOutput>,
  predicate: (value: TOutput) => boolean,
  options: RefineOptions,
): Schema<unknown, TOutput> {
  return createSchema(
    (input, path) => {
      const result = schema.parseAt(input, path);
      if (!result.success) return result;
      return predicate(result.value)
        ? result
        : parseFailure(
            schemaIssue(options.code ?? "custom", options.message, path),
          );
    },
    { kind: "refine", inner: schema, ...options },
  );
}

/** Maps a successfully parsed value to another output type. */
export function transformSchema<TInput, TOutput>(
  schema: Schema<unknown, TInput>,
  transform: (value: TInput) => TOutput,
): Schema<unknown, TOutput> {
  return createSchema(
    (input, path) => {
      const result = schema.parseAt(input, path);
      if (!result.success) return result;
      try {
        return parseSuccess(transform(result.value));
      } catch (error) {
        return parseFailure(
          schemaIssue(
            "transform_error",
            error instanceof Error ? error.message : String(error),
            path,
          ),
        );
      }
    },
    { kind: "transform", inner: schema },
  );
}

/** Maps raw input before passing it to a schema. */
export function preprocessSchema<TOutput>(
  preprocess: (input: unknown) => unknown,
  schema: Schema<unknown, TOutput>,
): Schema<unknown, TOutput> {
  return createSchema(
    (input, path) => {
      try {
        return schema.parseAt(preprocess(input), path);
      } catch (error) {
        return parseFailure(
          schemaIssue(
            "preprocess_error",
            error instanceof Error ? error.message : String(error),
            path,
          ),
        );
      }
    },
    { kind: "preprocess", inner: schema },
  );
}

/** Substitutes a freshly produced value when the input is `undefined`. */
export function defaultSchema<TOutput>(
  schema: Schema<unknown, TOutput>,
  getDefault: () => TOutput,
): Schema<unknown, TOutput> {
  return createSchema(
    (input, path) =>
      input === undefined
        ? parseSuccess(getDefault())
        : schema.parseAt(input, path),
    {
      kind: "default",
      inner: schema,
      getDefault,
      acceptsUndefined: true,
    },
  );
}

/** Feeds one schema's output into the next schema. */
export function pipeSchema<TIntermediate, TOutput>(
  first: Schema<unknown, TIntermediate>,
  second: Schema<unknown, TOutput>,
): Schema<unknown, TOutput> {
  return createSchema(
    (input, path) => {
      const firstResult = first.parseAt(input, path);
      return firstResult.success
        ? second.parseAt(firstResult.value, path)
        : firstResult;
    },
    { kind: "pipe", first, second },
  );
}
