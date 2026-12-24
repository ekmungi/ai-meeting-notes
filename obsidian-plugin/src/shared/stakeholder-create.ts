/**
 * Pure rules for adding a new stakeholder from the participants picker: when
 * the picker offers it, what the note file is called and what the note holds.
 */

import { sanitizeSegment } from "./format-utils";

/**
 * Turn the text typed in the picker into the base name of the new note.
 * Reuses the plugin's filename sanitizer, so a stakeholder note follows the
 * same rule as a meeting note, then collapses whitespace runs because a
 * doubled space is nearly always a typing slip and would create a second
 * note beside an existing one. "#", "^", "[" and "]" are legal in a file
 * name but break the [[link]] the meeting note writes for a participant, and
 * a leading dot gives a file Obsidian hides, so both are dropped as well.
 *
 * @param query Text typed in the search box.
 * @returns The base name without ".md"; "" when nothing usable remains.
 */
export function stakeholderFileName(query: string): string {
  return sanitizeSegment(query.replace(/[#^[\]]/g, " "))
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .trim();
}

/**
 * Decide whether the picker shows the "add as a new stakeholder" row.
 *
 * @param query     Text typed in the search box.
 * @param basenames Base names of the stakeholder notes that already exist.
 * @returns True when the query gives a usable file name that no existing
 *          stakeholder has, ignoring capitals.
 */
export function shouldOfferAdd(query: string, basenames: readonly string[]): boolean {
  const typed = query.trim().toLowerCase();
  const fileName = stakeholderFileName(query).toLowerCase();
  if (!typed || !fileName) return false;
  // The cleaned-up name is compared as well as the typed text, because the
  // note is saved under the cleaned-up name and must not shadow an existing one.
  return !basenames.some((b) => {
    const lower = b.toLowerCase();
    return lower === typed || lower === fileName;
  });
}

/**
 * Build the text of a new stakeholder note.
 *
 * @param templateText Text of the stakeholder template, or null when no
 *                     template is set or it could not be read.
 * @param name         The stakeholder's name (the note's base name).
 * @param date         Today's date as YYYY-MM-DD.
 * @returns The template with {{name}} and {{title}} replaced by the name and
 *          {{date}} by the date, and its `name` frontmatter field set to the
 *          name when the template has that field. "" without a template.
 */
export function buildStakeholderContent(templateText: string | null, name: string, date: string): string {
  if (templateText === null) return "";
  // One pass, so a placeholder that is part of the name itself is left alone.
  // A function, not a replacement string: a name such as "A $& B" would
  // otherwise be read as a replacement pattern.
  const values: Record<string, string> = { name, title: name, date };
  const filled = templateText.replace(/\{\{(name|title|date)\}\}/g, (_match, key: string) => values[key]);
  return setFrontmatterName(filled, name);
}

/**
 * Set the top-level `name` field of a note's frontmatter, when it has one.
 * The field is never added: a template without it is the user's choice.
 *
 * @param text Note text, with or without a frontmatter block.
 * @param name Value for the field.
 * @returns The text with the field's line rewritten; unchanged when there is
 *          no closed frontmatter block or no top-level `name` field in it.
 */
function setFrontmatterName(text: string, name: string): string {
  const lines = text.split("\n");
  // trimEnd also drops the "\r" of a Windows line ending.
  const isFence = (line: string): boolean => line.trimEnd() === "---";
  if (!isFence(lines[0])) return text;
  const end = lines.findIndex((line, i) => i > 0 && isFence(line));
  if (end === -1) return text;

  return lines
    .map((line, i) => {
      // An indented "name:" belongs to another field, so only column 0 counts.
      if (i === 0 || i >= end || !/^name\s*:/.test(line)) return line;
      const lineEnd = line.endsWith("\r") ? "\r" : "";
      return `name: ${yamlDoubleQuoted(name)}${lineEnd}`;
    })
    .join("\n");
}

/**
 * Write a string as a double-quoted YAML scalar, so a name holding "#", "'"
 * or a leading "[" cannot change the meaning of the frontmatter.
 *
 * @param value Text to quote.
 * @returns The quoted text, with backslashes and double quotes escaped.
 */
function yamlDoubleQuoted(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
