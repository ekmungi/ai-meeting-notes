/**
 * Multi-select modal over `.md` files in the configured stakeholders folder.
 * Features a search input (select-all on focus) and Obsidian toggle switches
 * per-row. OK button confirms the selection; Skip/Esc returns an empty list.
 * When given a create function, a name with no note can be added in place.
 */

import { App, Modal, Notice, ToggleComponent } from "obsidian";
import { blockBackdropDismiss } from "./modal-guard";
import { shouldOfferAdd, stakeholderFileName } from "./shared/stakeholder-create";
import { listMarkdownBasenames } from "./vault-files";

/**
 * Creates the note for a new stakeholder and resolves with the base name to
 * switch on, which is an existing note's name when one was already there.
 */
export type CreateStakeholder = (name: string) => Promise<string>;

export class ParticipantsModal extends Modal {
  private readonly folderPath: string;
  private readonly onChoose: (selected: string[]) => void;
  private readonly createStakeholder: CreateStakeholder | null;
  private readonly selected = new Set<string>();
  private resolved = false;
  private allNames: string[] = [];
  private listEl: HTMLElement | null = null;
  private searchEl: HTMLInputElement | null = null;
  /** Text of the search box exactly as typed; trimmed and lowered where used. */
  private searchQuery = "";
  /** True while a note is being created, so a second Enter cannot start another. */
  private adding = false;

  /**
   * @param app               Obsidian app reference.
   * @param folderPath        Vault path to the contacts/stakeholders folder.
   * @param onChoose          Callback with selected basenames.
   * @param preSelected       Optional basenames to pre-check on open.
   * @param createStakeholder Optional. When given, the picker offers to add a
   *                          typed name that has no note; without it the
   *                          picker only selects.
   */
  constructor(
    app: App,
    folderPath: string,
    onChoose: (selected: string[]) => void,
    preSelected?: string[],
    createStakeholder?: CreateStakeholder,
  ) {
    super(app);
    this.folderPath = folderPath;
    this.onChoose = onChoose;
    this.createStakeholder = createStakeholder ?? null;
    if (preSelected) {
      for (const name of preSelected) this.selected.add(name);
    }
  }

  onOpen(): void {
    blockBackdropDismiss(this);
    this._buildContent();
  }

  /** Build the heading, search box, list and buttons. */
  private _buildContent(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: "Select participants" });

    this.allNames = listMarkdownBasenames(this.app, this.folderPath);

    // With nothing to pick and no way to add, the search box would be a dead
    // end. With a create function it stays, so the first stakeholder can be added.
    if (this.allNames.length === 0 && !this.createStakeholder) {
      contentEl.createEl("p", {
        text: `No markdown files found in "${this.folderPath}". Check the stakeholders folder setting.`,
      });
      this._renderActionRow(contentEl);
      return;
    }

    const searchInput = contentEl.createEl("input");
    searchInput.type = "text";
    searchInput.placeholder = "Search stakeholders...";
    searchInput.style.width = "100%";
    searchInput.style.margin = "0.5em 0";
    searchInput.addEventListener("focus", () => searchInput.select());
    searchInput.addEventListener("input", () => {
      this.searchQuery = searchInput.value;
      this._renderList();
    });
    searchInput.addEventListener("keydown", (evt) => {
      // isComposing: Enter that confirms an input-method candidate is not a submit.
      if (evt.key !== "Enter" || evt.isComposing) return;
      // Only when the add row is the single row; otherwise Enter would add a
      // person while the user may have meant one of the matches above it.
      if (!this._offersAdd() || this._visibleNames().length > 0) return;
      evt.preventDefault();
      void this._addStakeholder();
    });
    this.searchEl = searchInput;
    setTimeout(() => {
      searchInput.focus();
      searchInput.select();
    }, 50);

    this.listEl = contentEl.createDiv({ cls: "mn-participants-list" });
    this.listEl.style.maxHeight = "300px";
    this.listEl.style.overflowY = "auto";
    this.listEl.style.margin = "0.5em 0";
    this.listEl.style.padding = "0.25em 0";
    this.listEl.style.border = "1px solid var(--background-modifier-border)";
    this.listEl.style.borderRadius = "4px";

    this._renderList();
    this._renderActionRow(contentEl);
  }

  onClose(): void {
    const { contentEl } = this;
    contentEl.empty();
    if (!this.resolved) {
      this.resolved = true;
      this.onChoose([]);
    }
  }

  /**
   * Stakeholders that match the search text.
   * @returns Every name when the search box is empty; otherwise the names
   *          that contain the typed text, ignoring capitals.
   */
  private _visibleNames(): string[] {
    const typed = this.searchQuery.trim().toLowerCase();
    if (!typed) return this.allNames;
    // The cleaned-up form is matched too: a person added as "Jan-Smit" from
    // the text "Jan/Smit" must stay visible under the text that created them.
    const fileName = stakeholderFileName(this.searchQuery).toLowerCase();
    return this.allNames.filter((name) => {
      const lower = name.toLowerCase();
      return lower.includes(typed) || (fileName !== "" && lower.includes(fileName));
    });
  }

  /**
   * Whether the list ends with the row that adds the typed name.
   * @returns True when adding is enabled and no stakeholder has that name.
   */
  private _offersAdd(): boolean {
    return this.createStakeholder !== null && shouldOfferAdd(this.searchQuery, this.allNames);
  }

  /** Render the filtered list of toggle rows, then the add row, into this.listEl. */
  private _renderList(): void {
    if (!this.listEl) return;
    this.listEl.empty();

    const names = this._visibleNames();
    const offersAdd = this._offersAdd();

    if (names.length === 0 && !offersAdd) {
      const canAddFirst = this.allNames.length === 0 && this.createStakeholder !== null;
      this.listEl.createEl("div", {
        text: canAddFirst ? "No stakeholders yet. Type a name to add the first one." : "No matches.",
        cls: "mn-participants-empty",
      }).style.padding = "0.5em";
      return;
    }

    for (const name of names) {
      const row = this.listEl.createDiv({ cls: "mn-participant-row" });
      row.style.display = "flex";
      row.style.alignItems = "center";
      row.style.justifyContent = "space-between";
      row.style.padding = "0.35em 0.6em";
      row.style.gap = "0.75em";

      const nameEl = row.createSpan({ text: name });
      nameEl.style.flex = "1";

      const toggleHost = row.createDiv();
      const toggle = new ToggleComponent(toggleHost);
      toggle.setValue(this.selected.has(name));
      toggle.onChange((value) => {
        if (value) this.selected.add(name);
        else this.selected.delete(name);
      });
    }

    if (offersAdd) this._renderAddRow(this.listEl, stakeholderFileName(this.searchQuery));
  }

  /**
   * Render the last row, which creates a note for the typed name.
   * @param parent The list element.
   * @param name   The name the note will get, shown so the user sees it first.
   */
  private _renderAddRow(parent: HTMLElement, name: string): void {
    const row = parent.createDiv({
      cls: "mn-participant-add-row",
      text: `+ Add "${name}" as a new stakeholder`,
    });
    row.style.padding = "0.35em 0.6em";
    row.style.cursor = "pointer";
    row.style.color = "var(--text-accent)";
    // A div is not reachable by keyboard on its own; these make it a button
    // for Tab and for screen readers.
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    row.addEventListener("click", () => void this._addStakeholder());
    row.addEventListener("keydown", (evt) => {
      if (evt.key !== "Enter" && evt.key !== " ") return;
      evt.preventDefault();
      void this._addStakeholder();
    });
  }

  /**
   * Create the note for the typed name, reload the list and switch the new
   * person on. The search text is kept. A failure is shown as a notice and
   * the picker stays open; this never rejects, because it runs from event
   * handlers that cannot catch.
   */
  private async _addStakeholder(): Promise<void> {
    const create = this.createStakeholder;
    const name = stakeholderFileName(this.searchQuery);
    if (!create || !name || this.adding) return;
    this.adding = true;
    try {
      const created = await create(name);
      // Closed while the note was being written: nothing is left to update.
      if (this.resolved) return;
      this.selected.add(created);
      const listed = listMarkdownBasenames(this.app, this.folderPath);
      // If the vault has not listed the new note yet, show it anyway so the
      // person the user just added is never missing from the list.
      this.allNames = listed.includes(created)
        ? listed
        : [...listed, created].sort((a, b) => a.localeCompare(b));
      this._renderList();
      // The click took focus to the row, which the re-render removed.
      this.searchEl?.focus();
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      new Notice(`Meeting Notes: could not add stakeholder "${name}" - ${why}`, 8000);
    } finally {
      this.adding = false;
    }
  }

  /** Render the Skip / OK buttons using plain DOM for reliable click handling. */
  private _renderActionRow(parent: HTMLElement): void {
    const row = parent.createDiv({ cls: "mn-action-row" });
    row.style.display = "flex";
    row.style.gap = "0.5em";
    row.style.justifyContent = "flex-end";
    row.style.marginTop = "1em";

    const skipBtn = row.createEl("button", { text: "Skip" });
    skipBtn.type = "button";
    skipBtn.addEventListener("click", () => this._finish([]));

    const okBtn = row.createEl("button", { text: "OK", cls: "mod-cta" });
    okBtn.type = "button";
    okBtn.addEventListener("click", () => {
      // A person being created is not in the selection yet; closing now
      // would drop them, so OK waits for the create to end.
      if (this.adding) return;
      this._finish(Array.from(this.selected));
    });
  }

  /**
   * Close the modal first, then invoke onChoose on the next tick.
   * Separating the calls avoids click-handler reentrancy issues where the
   * callback's synchronous work (e.g. opening a new modal) interferes with
   * Obsidian's close animation.
   */
  private _finish(result: string[]): void {
    if (this.resolved) return;
    this.resolved = true;
    const cb = this.onChoose;
    this.close();
    setTimeout(() => cb(result), 0);
  }
}
