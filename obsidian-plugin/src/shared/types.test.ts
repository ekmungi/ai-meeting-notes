// src/shared/types.test.ts
// Guards the speech-model list shown in settings: which models are offered and
// that each label tells the user the price or the retirement they are choosing.
import { describe, expect, it } from "vitest";
import { SPEECH_MODELS } from "./types";

/** Models AssemblyAI deprecated on 2026-11-17, with retirement planned for February 2027. */
const DEPRECATED = ["universal-streaming-english", "universal-streaming-multilingual", "universal-3-5-pro"] as const;

describe("SPEECH_MODELS", () => {
  it("offers the 3.7 realtime model that replaces the deprecated tiers", () => {
    expect(Object.keys(SPEECH_MODELS)).toContain("assemblyai-stt-3-7-realtime");
  });

  // Speaker labels are a paid add-on on this model, unlike on the older tiers,
  // so the label must show both figures or the user underestimates the cost.
  it("states the 3.7 realtime price and its speaker-label add-on", () => {
    const label = (SPEECH_MODELS as Record<string, string>)["assemblyai-stt-3-7-realtime"];
    expect(label).toContain("$0.30/hr");
    expect(label).toContain("$0.12/hr");
  });

  it("keeps the deprecated models selectable while they still work", () => {
    for (const model of DEPRECATED) expect(Object.keys(SPEECH_MODELS)).toContain(model);
  });

  it("labels every deprecated model with its retirement", () => {
    for (const model of DEPRECATED) {
      const label = (SPEECH_MODELS as Record<string, string>)[model];
      expect(label).toMatch(/deprecated/i);
      expect(label).toContain("2027");
    }
  });
});
