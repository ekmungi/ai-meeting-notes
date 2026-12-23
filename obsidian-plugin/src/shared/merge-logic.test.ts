/** Unit tests for reading a transcript file back during merge-on-stop. */
import { describe, it, expect } from "vitest";
import { extractTranscriptBody } from "./merge-logic";
import { buildTranscriptYaml } from "./yaml-builder";

const spoken = "**A:** Hello\n\n**B:** Hi\n";

describe("extractTranscriptBody", () => {
  it("returns only the spoken text of a newly written transcript", () => {
    const file = buildTranscriptYaml(new Date("2026-04-15T14:30:00"), "NT") + "\n" + spoken;
    expect(extractTranscriptBody(file).trim()).toBe(spoken.trim());
  });

  // Recordings made before the type became a plain value stay on disk as they are.
  it.each([
    ["type: [meeting-transcript]"],
    ["type:\n  - meeting-transcript"],
    ["tags: [meeting-transcript]"],
  ])("returns only the spoken text of an older transcript with %j", (oldLine) => {
    const file = `---\n${oldLine}\ndate: 2026-04-15\n---\n\n## Transcript\n\n${spoken}`;
    expect(extractTranscriptBody(file).trim()).toBe(spoken.trim());
  });
});
