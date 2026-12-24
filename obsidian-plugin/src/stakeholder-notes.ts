/**
 * Creates the vault note for a stakeholder added from the participants picker.
 * Kept out of the picker so the picker stays a view that is handed this work.
 */

import { App, Notice, TFile, TFolder, normalizePath } from "obsidian";
import { formatIsoDate } from "./shared/format-utils";
import { buildStakeholderContent } from "./shared/stakeholder-create";
import { listMarkdownBasenames } from "./vault-files";

/**
 * Create `<folder>/<name>.md` for a new stakeholder, or find the note that is
 * already there. Never overwrites: a note with the same name in other
 * capitals, or one that appeared through sync while this ran, is returned.
 *
 * @param app          Obsidian app reference.
 * @param folderPath   The stakeholders folder setting; created when missing.
 * @param templatePath The stakeholder template setting; "" for an empty note.
 * @param name         Base name of the note, already made safe as a file name.
 * @returns The base name of the stakeholder's note, to switch on in the picker.
 * @throws When no folder is set, the folder path is a file, or the vault
 *         refuses the write. The caller shows the message to the user.
 */
export async function createStakeholderNote(
  app: App,
  folderPath: string,
  templatePath: string,
  name: string,
): Promise<string> {
  if (!folderPath.trim()) throw new Error("no stakeholders folder is set");
  if (!name) throw new Error("the name is empty");
  const folder = normalizePath(folderPath);

  const existing = findStakeholder(app, folder, name);
  if (existing) return existing;

  await ensureFolder(app, folder);
  const template = await readTemplate(app, templatePath);
  const content = buildStakeholderContent(template.text, name, formatIsoDate(new Date()));

  try {
    await app.vault.create(normalizePath(`${folder}/${name}.md`), content);
  } catch (err) {
    // The note can appear between the check above and the write (sync, or a
    // file system that ignores capitals). Selecting it is what the user wants.
    const raced = findStakeholder(app, folder, name);
    if (raced) return raced;
    throw err;
  }

  // Said only after the write, so the notice never claims a note that failed.
  if (template.missing) {
    new Notice(`Stakeholder template not found: ${templatePath}. Created an empty note.`, 8000);
  }
  return name;
}

/**
 * Look for a stakeholder note with this name, ignoring capitals. Searches
 * subfolders too, because the picker lists them and must not show a twin.
 *
 * @returns The existing note's base name, or null when there is none.
 */
function findStakeholder(app: App, folder: string, name: string): string | null {
  const lower = name.toLowerCase();
  return listMarkdownBasenames(app, folder).find((b) => b.toLowerCase() === lower) ?? null;
}

/**
 * Make sure the stakeholders folder exists, creating it on the first add.
 *
 * @throws When the path is taken by a file, or the folder cannot be created.
 */
async function ensureFolder(app: App, folder: string): Promise<void> {
  const node = app.vault.getAbstractFileByPath(folder);
  if (node instanceof TFolder) return;
  if (node) throw new Error(`"${folder}" is a file, not a folder`);
  try {
    await app.vault.createFolder(folder);
  } catch (err) {
    // Another device may have created it a moment ago; that is not a failure.
    if (!(app.vault.getAbstractFileByPath(folder) instanceof TFolder)) throw err;
  }
}

/**
 * Read the stakeholder template as plain text. Templater code in it is not
 * run; the pure builder only replaces the three documented placeholders.
 *
 * @param templatePath The stakeholder template setting.
 * @returns `text` is null when no template is set or the file is missing;
 *          `missing` is true only when a path is set but no note is there.
 */
async function readTemplate(app: App, templatePath: string): Promise<{ text: string | null; missing: boolean }> {
  const trimmed = templatePath.trim();
  if (!trimmed) return { text: null, missing: false };
  const path = normalizePath(trimmed);
  // A path typed by hand often lacks the extension, so try it both ways.
  const file = app.vault.getAbstractFileByPath(path) ?? app.vault.getAbstractFileByPath(`${path}.md`);
  if (!(file instanceof TFile)) return { text: null, missing: true };
  return { text: await app.vault.read(file), missing: false };
}
