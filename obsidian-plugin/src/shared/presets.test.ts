// src/shared/presets.test.ts
// Guards the rules for saving a preset from the start dialogs: when a name is
// accepted, what is stored, and that the saved list is never changed in place.
import { describe, expect, it } from "vitest";
import { addPreset, checkPresetName, noteNameFor, templateForPreset } from "./presets";
import type { MeetingPreset } from "./types";

/** One existing preset, as the settings would hold it. */
const WEEKLY: MeetingPreset = {
  name: "Weekly sync",
  meetingType: "Standup",
  templatePath: "",
  participants: ["Ada", "Grace"],
};

describe("checkPresetName", () => {
  it("accepts a name no preset uses", () => {
    expect(checkPresetName(["Weekly sync"], "Design review")).toBeNull();
  });

  it("refuses a blank name", () => {
    expect(checkPresetName([], "   ")).toBe("empty-name");
  });

  // The first start dialog lists presets by name only, so two presets whose
  // names differ just in case or spacing could not be told apart.
  it("refuses a name already used, ignoring case and surrounding spaces", () => {
    expect(checkPresetName(["Weekly sync"], "  weekly SYNC ")).toBe("name-taken");
  });
});

describe("addPreset", () => {
  it("adds a preset with the given name, type, template and participants", () => {
    const result = addPreset([WEEKLY], {
      name: "One to one with Ada",
      meetingType: "One to One",
      templatePath: "Templates/One to One.md",
      participants: ["Ada"],
    });
    expect(result).toEqual({
      ok: true,
      presets: [
        WEEKLY,
        {
          name: "One to one with Ada",
          meetingType: "One to One",
          templatePath: "Templates/One to One.md",
          participants: ["Ada"],
        },
      ],
    });
  });

  it("stores the name without surrounding spaces", () => {
    const result = addPreset([], { ...WEEKLY, name: "  Retro  " });
    expect(result.ok && result.presets[0].name).toBe("Retro");
  });

  it("leaves the list it was given unchanged", () => {
    const original = [WEEKLY];
    addPreset(original, { ...WEEKLY, name: "Retro" });
    expect(original).toEqual([WEEKLY]);
  });

  // The caller keeps using its participant list for the note being built, so
  // a later change to that list must not reach the saved preset.
  it("does not share the participant list with the caller", () => {
    const participants = ["Ada"];
    const result = addPreset([], { ...WEEKLY, name: "Retro", participants });
    participants.push("Grace");
    expect(result.ok && result.presets[0].participants).toEqual(["Ada"]);
  });

  it("refuses a blank name", () => {
    expect(addPreset([WEEKLY], { ...WEEKLY, name: " " })).toEqual({ ok: false, reason: "empty-name" });
  });

  // Overwriting would silently replace another meeting's participants.
  it("refuses a name already used instead of overwriting it", () => {
    expect(addPreset([WEEKLY], { ...WEEKLY, name: "WEEKLY SYNC", participants: [] }))
      .toEqual({ ok: false, reason: "name-taken" });
  });
});

describe("templateForPreset", () => {
  it("stores no template when the note used none", () => {
    expect(templateForPreset(null, "Templates/Meeting.md")).toBe("");
  });

  // An empty template makes the preset follow the general setting, also after
  // that setting changes.
  it("stores no template when the note used the general template", () => {
    expect(templateForPreset("Templates/Meeting.md", "Templates/Meeting.md")).toBe("");
  });

  it("treats a leading or trailing slash as the same path", () => {
    expect(templateForPreset("/Templates/Meeting.md", "Templates/Meeting.md/")).toBe("");
  });

  it("stores the template when it differs from the general setting", () => {
    expect(templateForPreset("Templates/One to One.md", "Templates")).toBe("Templates/One to One.md");
  });
});

describe("noteNameFor", () => {
  it("names the note after the meeting type when no preset is being saved", () => {
    expect(noteNameFor("One to One", "")).toBe("One to One");
  });

  // A recording started from a preset is named after the preset. The recording
  // in which that preset is created must get the same name, or the first
  // meeting of a series is filed under a different name than the rest.
  it("names the note after the preset when one is being saved", () => {
    expect(noteNameFor("One to One", "Weekly sync with Ada")).toBe("Weekly sync with Ada");
  });

  it("ignores a preset name made of spaces only", () => {
    expect(noteNameFor("One to One", "   ")).toBe("One to One");
  });

  it("uses the preset name without surrounding spaces", () => {
    expect(noteNameFor("One to One", "  Retro ")).toBe("Retro");
  });
});
