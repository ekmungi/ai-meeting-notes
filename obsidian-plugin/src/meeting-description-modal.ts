/**
 * Last start dialog: an optional free-text meeting description and, when the
 * caller allows it, an optional name under which the choices made in the
 * earlier dialogs are saved as a preset.
 * Enter or OK confirms the typed values; Skip / Esc / close returns empty
 * values, so the note keeps its name and no preset is saved.
 * Mirrors participants-modal: defers the callback past close() to avoid
 * close-reentrancy when the callback kicks off file work.
 */
import { App, Modal } from "obsidian";
import { blockBackdropDismiss } from "./modal-guard";
import { checkPresetName } from "./shared/presets";

/** What the user entered in the dialog; both fields are "" when skipped. */
export interface MeetingDescriptionResult {
  /** Trimmed description, added to the note's file name. */
  description: string;
  /** Trimmed name to save the current choices under; "" means do not save. */
  presetName: string;
}

export class MeetingDescriptionModal extends Modal {
  private readonly onSubmit: (result: MeetingDescriptionResult) => void;
  private readonly presetNames: readonly string[] | null;
  private resolved = false;
  private value = "";
  private presetValue = "";
  private presetInput: HTMLInputElement | null = null;
  private presetError: HTMLElement | null = null;

  /**
   * @param app          Obsidian app reference.
   * @param onSubmit     Callback with the entered values (both "" if skipped).
   * @param presetNames  Names of the presets already saved, which enables the
   *                     "Save as preset" field; null hides the field (used when
   *                     the recording was started from a preset).
   */
  constructor(
    app: App,
    onSubmit: (result: MeetingDescriptionResult) => void,
    presetNames: readonly string[] | null = null,
  ) {
    super(app);
    this.onSubmit = onSubmit;
    this.presetNames = presetNames;
  }

  onOpen(): void {
    blockBackdropDismiss(this);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: "Meeting description" });
    contentEl.createEl("p", {
      text: "Optional. Added to the file name. Leave blank to skip.",
    });

    const input = this._createTextInput("e.g. Q3 Planning");
    input.addEventListener("input", () => { this.value = input.value; });
    setTimeout(() => input.focus(), 50);

    if (this.presetNames !== null) this._renderPresetField();

    const row = contentEl.createDiv();
    row.style.display = "flex";
    row.style.gap = "0.5em";
    row.style.justifyContent = "flex-end";
    row.style.marginTop = "1em";

    const skipBtn = row.createEl("button", { text: "Skip" });
    skipBtn.type = "button";
    skipBtn.addEventListener("click", () => this._finish({ description: "", presetName: "" }));

    const okBtn = row.createEl("button", { text: "OK", cls: "mod-cta" });
    okBtn.type = "button";
    okBtn.addEventListener("click", () => this._confirm());
  }

  onClose(): void {
    this.contentEl.empty();
    if (!this.resolved) {
      this.resolved = true;
      this.onSubmit({ description: "", presetName: "" });
    }
  }

  /**
   * Add a full-width text input that confirms the dialog on Enter.
   * @param placeholder - Example text shown while the input is empty.
   * @returns The created input element.
   */
  private _createTextInput(placeholder: string): HTMLInputElement {
    const input = this.contentEl.createEl("input");
    input.type = "text";
    input.placeholder = placeholder;
    input.style.width = "100%";
    input.style.margin = "0.5em 0";
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); this._confirm(); }
    });
    return input;
  }

  /** Render the optional "Save as preset" name field and its error line. */
  private _renderPresetField(): void {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Save as preset" });
    contentEl.createEl("p", {
      text: "Optional. Saves this meeting type, template and participants under a name for one-click setup. Leave blank to skip.",
    });

    const input = this._createTextInput("e.g. Weekly one to one");
    input.addEventListener("input", () => {
      this.presetValue = input.value;
      this._setPresetError("");
    });
    this.presetInput = input;

    const error = contentEl.createEl("p");
    error.style.color = "var(--text-error)";
    error.style.margin = "0";
    error.style.display = "none";
    this.presetError = error;
  }

  /**
   * Show or clear the message under the preset name.
   * @param message - Text to show; "" hides the line.
   */
  private _setPresetError(message: string): void {
    if (!this.presetError) return;
    this.presetError.setText(message);
    this.presetError.style.display = message ? "" : "none";
  }

  /**
   * Handle OK or Enter: keep the dialog open when the preset name is already
   * in use, so no existing preset is overwritten; otherwise finish.
   */
  private _confirm(): void {
    const presetName = this.presetValue.trim();
    if (this.presetNames !== null && presetName !== ""
      && checkPresetName(this.presetNames, presetName) === "name-taken") {
      this._setPresetError(`A preset named "${presetName}" already exists. Choose another name.`);
      this.presetInput?.focus();
      return;
    }
    this._finish({ description: this.value, presetName });
  }

  /** Close first, then fire the callback on the next tick. */
  private _finish(result: MeetingDescriptionResult): void {
    if (this.resolved) return;
    this.resolved = true;
    const cb = this.onSubmit;
    this.close();
    setTimeout(() => cb({ description: result.description.trim(), presetName: result.presetName.trim() }), 0);
  }
}
