import { describe, expect, it } from "vitest";
import {
  formatDepartmentLabel,
  formatEmployeeStatusLabel,
  getEmployeeIdPrefix,
} from "../labels";

describe("domain labels and id prefixes", () => {
  it("formats department labels", () => {
    expect(formatDepartmentLabel("SALLE")).toBe("Salle");
    expect(formatDepartmentLabel("CUISINE")).toBe("Cuisine");
  });

  it("formats employee status labels", () => {
    expect(formatEmployeeStatusLabel("CONTRACT")).toBe("Contrat");
    expect(formatEmployeeStatusLabel("EXTRA")).toBe("Extra");
  });

  it("returns employee id prefixes", () => {
    expect(getEmployeeIdPrefix("CONTRACT")).toBe("emp");
    expect(getEmployeeIdPrefix("EXTRA")).toBe("ext");
  });
});
