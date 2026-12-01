import { describe, it, expect } from "vitest";
import { cleanFunnel, thesisError, isThesisIncomplete, THESIS_MAX, FINDING_MAX } from "../../src/utils/journal.js";

// thesisError (§J3): both "Why you bought it" + "What would change your mind" are
// required to save a thesis; the manual-research funnel stays optional.
describe("thesisError", () => {
  it("flags an empty thesis (nothing written)", () => {
    expect(thesisError("", "")).toMatch(/haven.t written/i);
    expect(thesisError("   ", "\n")).toMatch(/haven.t written/i);
  });
  it("flags only the missing 'Why you bought it'", () => {
    const e = thesisError("", "GitHub goes quiet");
    expect(e).toMatch(/Why you bought it/i);
    expect(e).toMatch(/required/i);
  });
  it("flags only the missing 'What would change your mind'", () => {
    const e = thesisError("active GitHub", "");
    expect(e).toMatch(/What would change your mind/i);
    expect(e).toMatch(/required/i);
  });
  it("returns empty string when both are filled (funnel not required)", () => {
    expect(thesisError("active GitHub", "GitHub goes quiet")).toBe("");
    expect(thesisError("  a  ", "  b  ")).toBe("");
  });
});

// cleanFunnel turns the three raw funnel text inputs (#27) into a stored object,
// or null when there's nothing worth persisting.
describe("cleanFunnel", () => {
  it("returns null for null/undefined input", () => {
    expect(cleanFunnel(null)).toBe(null);
    expect(cleanFunnel(undefined)).toBe(null);
  });

  it("returns null when every field is empty or whitespace", () => {
    expect(cleanFunnel({ dilution: "", volume: "   ", yield: "\n" })).toBe(null);
  });

  it("keeps only the non-empty fields, trimmed", () => {
    expect(cleanFunnel({ dilution: "  big unlock  ", volume: "", yield: "real fees" })).toEqual({
      dilution: "big unlock",
      yield: "real fees",
    });
  });

  it("ignores unknown keys", () => {
    expect(cleanFunnel({ dilution: "x", bogus: "nope" })).toEqual({ dilution: "x" });
  });

  it("tolerates missing fields", () => {
    expect(cleanFunnel({ volume: "thin book" })).toEqual({ volume: "thin book" });
  });
});

// R24-2: the derived "Incomplete" flag — a thesis missing either required answer.
// Derived only (no schema/status change): it auto-clears once both are filled.
describe("isThesisIncomplete (R24)", () => {
  it("flags a journal missing either required answer", () => {
    expect(isThesisIncomplete({ thesis: "why", changeMyMind: "" })).toBe(true);
    expect(isThesisIncomplete({ thesis: "", changeMyMind: "signal" })).toBe(true);
    expect(isThesisIncomplete({ thesis: "  ", changeMyMind: "signal" })).toBe(true); // whitespace-only
    expect(isThesisIncomplete({ funnel: { dilution: "x" } })).toBe(true);            // findings only
  });
  it("clears once both answers are filled", () => {
    expect(isThesisIncomplete({ thesis: "why", changeMyMind: "signal" })).toBe(false);
  });
});

describe("very lean journal caps", () => {
  it("BUG-230: the thesis questions cap at 500 and each optional finding at 250", () => {
    expect(THESIS_MAX).toBe(500);
    expect(FINDING_MAX).toBe(250);
  });
  it("BUG-230: cleanFunnel trims a finding to 250 chars", () => {
    expect(cleanFunnel({ dilution: "d".repeat(400) }).dilution).toHaveLength(250);
  });
});
