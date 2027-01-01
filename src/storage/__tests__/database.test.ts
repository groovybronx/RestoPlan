import { describe, expect, it } from "vitest";
import { isPublishedTemplatesRecord } from "../database";

describe("isPublishedTemplatesRecord", () => {
  it("accepts an empty record", () => {
    expect(isPublishedTemplatesRecord({})).toBe(true);
  });

  it("accepts valid WeekTemplate entries", () => {
    expect(
      isPublishedTemplatesRecord({
        "2026-W01": {
          id: "tpl-1",
          name: "Été",
          createdAt: "2026-01-01T00:00:00.000Z",
          color: "#0EA5E9",
          isDefault: true,
          shifts: [],
        },
      }),
    ).toBe(true);
  });

  it("rejects non-objects, arrays, and malformed template entries", () => {
    expect(isPublishedTemplatesRecord(null)).toBe(false);
    expect(isPublishedTemplatesRecord([])).toBe(false);
    expect(isPublishedTemplatesRecord("bad")).toBe(false);
    expect(isPublishedTemplatesRecord({ "2026-W01": { id: "missing" } })).toBe(
      false,
    );
    expect(isPublishedTemplatesRecord({ "2026-W01": null })).toBe(false);
  });
});
