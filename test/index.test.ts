import { numberSchema, stringSchema } from "@lucid-softworks/schema-primitives";
import { describe, expect, expectTypeOf, it } from "vitest";

import {
  defaultSchema,
  pipeSchema,
  preprocessSchema,
  refineSchema,
  transformSchema,
} from "../src/index.js";

describe("refineSchema", () => {
  it("accepts matching outputs and supports type guards", () => {
    const schema = refineSchema(
      stringSchema(),
      (value): value is `id_${string}` => value.startsWith("id_"),
      { code: "identifier", message: "Expected an identifier" },
    );
    expect(schema.parse("id_1")).toBe("id_1");
    expectTypeOf(schema.parse("id_1")).toEqualTypeOf<`id_${string}`>();
    expect(schema.definition).toMatchObject({
      code: "identifier",
      kind: "refine",
      message: "Expected an identifier",
    });
  });

  it("rejects failed predicates and preserves inner failures", () => {
    const schema = refineSchema(numberSchema(), (value) => value > 0, {
      message: "Expected positive",
    });
    expect(() => schema.parse(-1)).toThrow("Expected positive");
    expect(() => schema.parse("1")).toThrow("Expected number");
  });
});

describe("transformSchema", () => {
  it("maps successful values and preserves parse failures", () => {
    const schema = transformSchema(stringSchema(), (value) => value.length);
    expect(schema.parse("abc")).toBe(3);
    expect(() => schema.parse(1)).toThrow("Expected string");
  });

  it.each([
    [
      () => {
        throw new Error("broken");
      },
      "broken",
    ],
    [
      () => {
        throw "plain";
      },
      "plain",
    ],
  ])("turns thrown transformations into issues", (transform, message) => {
    expect(() => transformSchema(stringSchema(), transform).parse("x")).toThrow(
      message,
    );
  });
});

describe("preprocessSchema", () => {
  it("coerces raw values before parsing", () => {
    const schema = preprocessSchema((input) => Number(input), numberSchema());
    expect(schema.parse("42")).toBe(42);
  });

  it.each([
    [new Error("bad input"), "bad input"],
    ["plain input", "plain input"],
  ])("turns thrown preprocessing into issues", (failure, message) => {
    const schema = preprocessSchema(() => {
      throw failure;
    }, numberSchema());
    expect(() => schema.parse("x")).toThrow(message);
  });
});

describe("defaults and pipelines", () => {
  it("creates a fresh default only for undefined", () => {
    let calls = 0;
    const schema = defaultSchema(stringSchema(), () => {
      calls += 1;
      return "default";
    });
    expect(schema.parse(undefined)).toBe("default");
    expect(schema.parse("given")).toBe("given");
    expect(calls).toBe(1);
    expect(schema.definition).toMatchObject({
      acceptsUndefined: true,
      kind: "default",
    });
  });

  it("passes one parser output into the next", () => {
    const schema = pipeSchema(
      transformSchema(stringSchema(), Number),
      numberSchema({ integer: true }),
    );
    expect(schema.parse("2")).toBe(2);
    expect(() => schema.parse(2)).toThrow("Expected string");
    expect(() => schema.parse("2.5")).toThrow("Expected an integer");
  });
});
