// src/shared/presets.ts
// Rules for saving a meeting preset from the start dialogs. Pure functions with
// no Obsidian imports, so the dialog and the save step share one rule.
import type { MeetingPreset } from "./types";

/** Why a candidate preset is refused. */
export type PresetRefusal = "empty-name" | "name-taken";

/** Outcome of adding a preset: the new list, or the reason it was refused. */
export type AddPresetResult =
  | { ok: true; presets: MeetingPreset[] }
  | { ok: false; reason: PresetRefusal };

/** Fold a preset name for comparison: surrounding spaces and case do not count. */
function foldName(name: string): string {
  return name.trim().toLowerCase();
}

/** Fold a vault path for comparison: slashes at either end do not count. */
function foldPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

/**
 * Check whether a preset may be saved under `name`.
 * @param existingNames - Names of the presets already saved.
 * @param name - The name the user typed.
 * @returns null when the name is free, otherwise the reason for refusing it.
 */
export function checkPresetName(existingNames: readonly string[], name: string): PresetRefusal | null {
  const folded = foldName(name);
  if (folded === "") return "empty-name";
  // The start dialog lists presets by name only, so two names that differ just
  // in case or spacing could not be told apart.
  if (existingNames.some((existing) => foldName(existing) === folded)) return "name-taken";
  return null;
}

/**
 * Add a preset to the saved list without changing the list it is given.
 * An existing preset is never overwritten: a name already in use is refused.
 * @param presets - The presets saved so far.
 * @param candidate - The preset to add; its name is stored without surrounding spaces.
 * @returns The new list, or the reason the candidate was refused.
 */
export function addPreset(presets: readonly MeetingPreset[], candidate: MeetingPreset): AddPresetResult {
  const reason = checkPresetName(presets.map((p) => p.name), candidate.name);
  if (reason) return { ok: false, reason };
  const stored: MeetingPreset = {
    name: candidate.name.trim(),
    meetingType: candidate.meetingType,
    templatePath: candidate.templatePath,
    // Copied because the caller goes on using its own list for the note.
    participants: [...candidate.participants],
  };
  return { ok: true, presets: [...presets, stored] };
}

/**
 * Choose the name a meeting note is filed under at the end of the start
 * dialogs. A recording started from a preset is named after the preset, so
 * the recording in which that preset is created takes the same name;
 * otherwise the first meeting of a series would be filed under its type and
 * every later one under the preset.
 * @param meetingType - Meeting type chosen in the first dialog.
 * @param presetName - Name typed under "Save as preset"; "" when none.
 * @returns The preset name when one was typed, otherwise the meeting type.
 */
export function noteNameFor(meetingType: string, presetName: string): string {
  return presetName.trim() || meetingType;
}

/**
 * Decide which template a preset saved from the start dialogs stores.
 * A preset with an empty template follows the general template setting, also
 * after that setting changes, so the path is stored only when it differs.
 * @param noteTemplate - Template used for the note being built; null when none.
 * @param generalTemplate - The general template setting (a file, a folder or "").
 * @returns The path to store, or "" to follow the general setting.
 */
export function templateForPreset(noteTemplate: string | null, generalTemplate: string): string {
  if (!noteTemplate) return "";
  return foldPath(noteTemplate) === foldPath(generalTemplate) ? "" : noteTemplate;
}
