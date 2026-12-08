import { describe, expect, it } from "vitest";

import bn from "../messages/bn.json";
import en from "../messages/en.json";

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];

  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("translations", () => {
  it("has the same keys in English and Bangla", () => {
    expect(flattenKeys(bn).sort()).toEqual(flattenKeys(en).sort());
  });

  it("has no empty strings", () => {
    function values(value: unknown): string[] {
      if (typeof value === "string") return [value];
      if (typeof value !== "object" || value === null) return [];
      return Object.values(value).flatMap(values);
    }

    expect(values(en).every((value) => value.trim().length > 0)).toBe(true);
    expect(values(bn).every((value) => value.trim().length > 0)).toBe(true);
  });
});
