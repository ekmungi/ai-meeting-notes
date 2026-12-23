// src/transcription/turn-handler.test.ts
// Port-fidelity tests for fragment buffering, speaker mapping, force-endpoint timing.
import { describe, expect, it } from "vitest";
import { ENDPOINTING_PRESETS, TurnHandler, isFragment } from "./turn-handler";
import type { Segment } from "./turn-handler";

function make(opts: { speakerLabels?: boolean } = {}) {
  const segments: Segment[] = [];
  const forced: number[] = [];
  let now = 0;
  const h = new TurnHandler({
    speakerLabels: opts.speakerLabels ?? false,
    forceEndpointIntervalSeconds: 20,
    onSegment: (s) => segments.push(s),
    onForceEndpoint: () => forced.push(now),
    now: () => now,
  });
  return { h, segments, forced, advance: (s: number) => { now += s; } };
}

describe("isFragment", () => {
  it("single words and generic two-word phrases are fragments", () => {
    expect(isFragment("Okay.")).toBe(true);
    expect(isFragment("the meeting")).toBe(true);
  });
  it("whitelisted two-word phrases are complete", () => {
    expect(isFragment("Thank you.")).toBe(false);
    expect(isFragment("Sounds good")).toBe(false);
  });
  it("three words starting with a conjunction are fragments", () => {
    expect(isFragment("and the rest")).toBe(true);
    expect(isFragment("we shipped it")).toBe(false);
  });
});

describe("TurnHandler", () => {
  it("emits formatted finals; partials flagged is_partial", () => {
    const { h, segments } = make();
    h.handleTurn({ transcript: "Hello there everyone.", turn_is_formatted: false, end_of_turn: false, turn_order: 0 });
    expect(segments[0].is_partial).toBe(true);
    h.handleTurn({ transcript: "Hello there everyone.", turn_is_formatted: true, end_of_turn: true, turn_order: 0 });
    expect(segments[1]).toMatchObject({ text: "Hello there everyone.", is_partial: false, speaker: null });
  });

  // The 3.7 realtime models mark every Turn as formatted, partials included, so
  // end_of_turn is the only thing that separates a preview from a saved final.
  it("treats a formatted turn that has not ended as a partial", () => {
    const { h, segments } = make();
    h.handleTurn({ transcript: "My name is", turn_is_formatted: true, end_of_turn: false, turn_order: 0 });
    expect(segments).toHaveLength(1);
    expect(segments[0].is_partial).toBe(true);
  });

  // Background noise can make the 3.7 realtime model open a turn and close it
  // with an empty final, which must not reach the transcript.
  it("ignores a final with an empty transcript", () => {
    const { h, segments } = make();
    h.handleTurn({ transcript: "", turn_is_formatted: true, end_of_turn: true, turn_order: 0 });
    h.flush();
    expect(segments).toHaveLength(0);
  });

  it("buffers fragments and merges them into the next substantive final", () => {
    const { h, segments } = make();
    h.handleTurn({ transcript: "Okay.", turn_is_formatted: true, end_of_turn: true, turn_order: 0 });
    expect(segments.filter((s) => !s.is_partial)).toHaveLength(0);   // buffered
    h.handleTurn({ transcript: "Let us start the review.", turn_is_formatted: true, end_of_turn: true, turn_order: 0 });
    const finals = segments.filter((s) => !s.is_partial);
    expect(finals).toHaveLength(1);
    expect(finals[0].text).toBe("Okay let us start the review.");   // lowercased continuation
  });

  it("flush() emits buffered fragments", () => {
    const { h, segments } = make();
    h.handleTurn({ transcript: "Right.", turn_is_formatted: true, end_of_turn: true, turn_order: 0 });
    h.flush();
    expect(segments.filter((s) => !s.is_partial)[0].text).toBe("Right");
  });

  it("uses the native speaker_label, not turn_order, when enabled", () => {
    const { h, segments } = make({ speakerLabels: true });
    // turn_order is deliberately misaligned with speaker_label: if the old
    // turn_order mapping were still used these would render "F"/"J", proving
    // the label comes from speaker_label.
    h.handleTurn({ transcript: "First speaker talking now.", turn_is_formatted: true, end_of_turn: true, turn_order: 5, speaker_label: "B" });
    h.handleTurn({ transcript: "Second speaker talking now.", turn_is_formatted: true, end_of_turn: true, turn_order: 9, speaker_label: "A" });
    const finals = segments.filter((s) => !s.is_partial);
    expect(finals[0].speaker).toBe("B");
    expect(finals[1].speaker).toBe("A");
  });

  it("leaves speaker null when diarization is off", () => {
    const { h, segments } = make({ speakerLabels: false });
    h.handleTurn({ transcript: "Anyone speaking here.", turn_is_formatted: true, end_of_turn: true, turn_order: 0, speaker_label: "A" });
    expect(segments.filter((s) => !s.is_partial)[0].speaker).toBeNull();
  });

  it("requests force endpoint after 20s of partial-only speech", () => {
    const { h, forced, advance } = make();
    h.handleTurn({ transcript: "going on and on", turn_is_formatted: false, end_of_turn: false, turn_order: 0 });
    expect(forced).toHaveLength(0);
    advance(21);
    h.handleTurn({ transcript: "going on and on still", turn_is_formatted: false, end_of_turn: false, turn_order: 0 });
    expect(forced).toHaveLength(1);
  });

  // AssemblyAI labels turns under ~1s "PENDING" because there is not enough
  // audio for a reliable speaker embedding (ISS-012). It is a sentinel, not a
  // speaker, and must never reach the transcript.
  it("treats the PENDING sentinel as an unknown speaker", () => {
    const { h, segments } = make({ speakerLabels: true });
    h.handleTurn({ transcript: "Yeah exactly right.", turn_is_formatted: true, end_of_turn: true, turn_order: 0, speaker_label: "PENDING" });
    expect(segments[0].speaker).toBeNull();
  });

  it("still reports real speakers around a PENDING turn", () => {
    const { h, segments } = make({ speakerLabels: true });
    h.handleTurn({ transcript: "Good morning to everyone.", turn_is_formatted: true, end_of_turn: true, turn_order: 0, speaker_label: "A" });
    h.handleTurn({ transcript: "Yeah exactly right now.", turn_is_formatted: true, end_of_turn: true, turn_order: 1, speaker_label: "PENDING" });
    h.handleTurn({ transcript: "Let us begin the review.", turn_is_formatted: true, end_of_turn: true, turn_order: 2, speaker_label: "B" });
    expect(segments.map((s) => s.speaker)).toEqual(["A", null, "B"]);
  });

  // turn_order is the key SpeakerRevision uses to correct earlier turns
  // (ISS-011), so finals must carry it through to the transcript.
  it("carries turn_order onto final segments", () => {
    const { h, segments } = make({ speakerLabels: true });
    h.handleTurn({ transcript: "Good morning to everyone.", turn_is_formatted: true, end_of_turn: true, turn_order: 7, speaker_label: "A" });
    expect(segments[0].turn_order).toBe(7);
  });
});

describe("ENDPOINTING_PRESETS", () => {
  it("has the four presets with v3 turn-silence params", () => {
    expect(ENDPOINTING_PRESETS.conservative.min_turn_silence).toBe(300);
    expect(ENDPOINTING_PRESETS.conservative.max_turn_silence).toBe(2000);
    expect(Object.keys(ENDPOINTING_PRESETS)).toEqual(
      ["aggressive", "balanced", "conservative", "very_conservative"]);
  });
});
