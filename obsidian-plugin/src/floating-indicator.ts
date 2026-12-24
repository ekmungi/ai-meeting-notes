/**
 * Floating recording indicator -- appears as an always-on-top mini window
 * when Obsidian loses focus during an active recording.
 *
 * Creates a raw Electron BrowserWindow via @electron/remote for exact
 * size control (no Obsidian workspace chrome or minimum size constraints).
 * Button clicks communicate back via document.title changes.
 */

import type { App } from "obsidian";
import {
  PAUSE_BUTTON,
  indicatorActionTitle,
  indicatorWindowPosition,
  parseIndicatorAction,
  toggleButtonFor,
} from "./shared/indicator-actions";
import type { IndicatorPosition, ToggleButton } from "./shared/indicator-actions";

/** Position options for the floating indicator. */
export type { IndicatorPosition };

/** Callbacks for floating indicator actions. */
interface IndicatorCallbacks {
  onStop: () => void;
  onNavigate: () => void;
  onPause: () => void;
  onResume: () => void;
}

/** Margin from screen edges in pixels. */
const EDGE_MARGIN = 4;
/** Window width — just enough for a single column of buttons. */
const WIN_WIDTH = 58;
/** Window height — three 50px buttons + two 6px gaps + 8px padding, plus 2px of slack. */
const WIN_HEIGHT = 172;

/**
 * Inline HTML loaded into the raw BrowserWindow (no node/electron deps).
 *
 * @param toggle What the pause/resume button offers when the window opens.
 *   Both of its fields come from fixed constants, never from user data, so
 *   they are safe to write into the markup.
 * @returns The complete HTML document for the panel.
 */
export function buildFloatHtml(toggle: ToggleButton): string {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>float</title>
<style>
  html, body {
    margin: 0; padding: 0; overflow: hidden;
    width: 100%; height: 100%;
    background: #1e1e1e;
    -webkit-app-region: drag;
  }
  .panel {
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    gap: 6px; width: 100%; height: 100%;
    box-sizing: border-box; padding: 4px;
  }
  .btn {
    width: 50px; height: 50px;
    border: none; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    border-radius: 8px;
    -webkit-app-region: no-drag;
    transition: background 0.12s;
  }
  .btn svg { width: 28px; height: 28px; }
  .stop { background: #dc2626; }
  .stop:hover { background: #b91c1c; }
  .stop svg { fill: white; }
  .nav { background: rgba(255,255,255,0.08); }
  .nav:hover { background: rgba(255,255,255,0.15); }
  .nav svg { stroke: #c0c0c0; fill: none; }
  .nav:hover svg { stroke: white; }
  .toggle { background: rgba(255,255,255,0.08); }
  .toggle:hover { background: rgba(255,255,255,0.15); }
  .toggle svg { fill: #c0c0c0; }
  .toggle:hover svg { fill: white; }
  /* Amber while paused, so a recording left paused is noticed. */
  .toggle[data-action="resume"] { background: #d97706; }
  .toggle[data-action="resume"]:hover { background: #b45309; }
  .toggle[data-action="resume"] svg { fill: white; }
  /* Both icons are in the page; the button's state picks the one to show. */
  .toggle[data-action="pause"] .icon-resume,
  .toggle[data-action="resume"] .icon-pause { display: none; }
</style>
</head><body>
<div class="panel">
  <button class="btn toggle" id="toggle" data-action="${toggle.action}" title="${toggle.title}">
    <svg class="icon-pause" viewBox="2 2 14 14"><rect x="4.5" y="4" width="3" height="10" rx="1"/><rect x="10.5" y="4" width="3" height="10" rx="1"/></svg>
    <svg class="icon-resume" viewBox="2 2 14 14"><path d="M6 4.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1l-7.3-4.8A.6.6 0 0 0 6 4.2z"/></svg>
  </button>
  <button class="btn stop" id="stop" title="Stop recording">
    <svg viewBox="2 2 14 14"><rect x="4" y="4" width="10" height="10" rx="2"/></svg>
  </button>
  <button class="btn nav" id="nav" title="Back to Obsidian">
    <svg viewBox="1 2 15 14"><path d="M6 9L3 12l3 3M3 12h7a4 4 0 0 0 0-8H7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>
</div>
</body></html>`;
}

/**
 * Script that wires the panel's buttons to title changes, the only channel the
 * panel has back to the plugin.
 *
 * @returns JavaScript source to run once in the panel's page.
 */
export function buildClickScript(): string {
  const toggleTitles = JSON.stringify({
    pause: indicatorActionTitle("pause"),
    resume: indicatorActionTitle("resume"),
  });
  return `
    (() => {
      document.getElementById("stop").addEventListener("click", () => {
        document.title = ${JSON.stringify(indicatorActionTitle("stop"))};
      });
      document.getElementById("nav").addEventListener("click", () => {
        document.title = ${JSON.stringify(indicatorActionTitle("nav"))};
      });
      // The window reports a title only when it changes, and this button can
      // ask for the same action twice in a row, so each click gets a counter.
      const toggleTitles = ${toggleTitles};
      const toggle = document.getElementById("toggle");
      let clicks = 0;
      toggle.addEventListener("click", () => {
        const title = toggleTitles[toggle.dataset.action];
        if (!title) return;
        clicks += 1;
        document.title = title + ":" + clicks;
      });
    })();
  `;
}

/**
 * Script that switches the pause/resume button to a new state.
 *
 * @param toggle What the button should offer now. Its fields are fixed
 *   constants; they are still JSON-encoded so the script cannot be broken by
 *   a quote in a future tooltip.
 * @returns JavaScript source to run in the panel's page.
 */
export function buildToggleScript(toggle: ToggleButton): string {
  return `
    (() => {
      const toggle = document.getElementById("toggle");
      if (!toggle) return;
      toggle.dataset.action = ${JSON.stringify(toggle.action)};
      toggle.title = ${JSON.stringify(toggle.title)};
    })();
  `;
}

/**
 * Manages a floating always-on-top mini window that shows recording
 * controls when Obsidian loses focus. Uses a raw Electron BrowserWindow
 * for pixel-perfect sizing (no Obsidian popout chrome).
 */
export class FloatingIndicator {
  private app: App;
  private callbacks: IndicatorCallbacks;
  private position: IndicatorPosition = "center-right";
  private floatWin: any = null;
  private boundOnBlur: (() => void) | null = null;
  private boundOnFocus: (() => void) | null = null;
  private isVisible = false;
  private isActive = false;
  /** What the pause/resume button offers; kept so a new window opens in the right state. */
  private toggle: ToggleButton = PAUSE_BUTTON;
  /** True once the window's page has loaded and can run scripts. */
  private isLoaded = false;

  constructor(app: App, callbacks: IndicatorCallbacks) {
    this.app = app;
    this.callbacks = callbacks;
  }

  /**
   * Tell the panel the plugin's recording state, so its pause/resume button
   * follows a pause or resume made anywhere (command, status bar, the panel).
   *
   * @param state The plugin state. States other than recording and paused
   *   are ignored, because the panel is hidden in them.
   */
  setRecordingState(state: string): void {
    const toggle = toggleButtonFor(state);
    if (!toggle) return;
    this.toggle = toggle;
    this._applyToggle();
  }

  /** Begin monitoring main window focus. Call when recording starts. */
  activate(position: IndicatorPosition): void {
    if (this.isActive) return;
    this.isActive = true;
    this.position = position;
    this._registerFocusListeners();
  }

  /** Stop monitoring and hide the panel. Call when recording stops. */
  deactivate(): void {
    this.isActive = false;
    this.hide();
    this._removeFocusListeners();
  }

  /** Show the floating indicator window. */
  show(): void {
    if (this.isVisible || !this.isActive) return;
    this.isVisible = true;
    this._createWindow();
  }

  /** Hide the floating indicator window. */
  hide(): void {
    if (!this.isVisible) return;
    this.isVisible = false;
    this._destroyWindow();
  }

  /** Clean up all resources. Call on plugin unload. */
  destroy(): void {
    this.deactivate();
  }

  // --- Private: Focus Listeners ---

  private _registerFocusListeners(): void {
    this.boundOnBlur = () => {
      if (this.isActive) this.show();
    };
    this.boundOnFocus = () => {
      this.hide();
    };
    window.addEventListener("blur", this.boundOnBlur);
    window.addEventListener("focus", this.boundOnFocus);
  }

  private _removeFocusListeners(): void {
    if (this.boundOnBlur) window.removeEventListener("blur", this.boundOnBlur);
    if (this.boundOnFocus) window.removeEventListener("focus", this.boundOnFocus);
    this.boundOnBlur = null;
    this.boundOnFocus = null;
  }

  // --- Private: Raw Electron BrowserWindow ---

  /** Try to get @electron/remote module. */
  private _getRemote(): any {
    try {
      return (window as any).require("@electron/remote");
    } catch {
      return null;
    }
  }

  /** Create a raw Electron BrowserWindow (no Obsidian chrome). */
  private _createWindow(): void {
    if (this.floatWin) return;

    const remote = this._getRemote();
    if (!remote?.BrowserWindow) {
      console.warn("FloatingIndicator: @electron/remote not available");
      this.isVisible = false;
      return;
    }

    const pos = this._calculatePosition(remote);

    this.floatWin = new remote.BrowserWindow({
      x: pos.x,
      y: pos.y,
      width: WIN_WIDTH,
      height: WIN_HEIGHT,
      frame: false,
      transparent: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: true,
      show: false,
      backgroundColor: "#1e1e1e",
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    // Load inline HTML
    this.floatWin.loadURL(
      "data:text/html;charset=utf-8," + encodeURIComponent(buildFloatHtml(this.toggle)),
    );

    // Once content is rendered, wire button clicks and show
    this.floatWin.webContents.once("did-finish-load", () => {
      if (!this.floatWin || !this.isVisible) return;

      // Inject click handlers that signal back via title change
      this.floatWin.webContents.executeJavaScript(buildClickScript());

      // The state may have changed while the page was loading, after the
      // markup was built.
      this.isLoaded = true;
      this._applyToggle();

      this.floatWin.showInactive();
    });

    // Listen for title changes as button-click signals
    this.floatWin.on("page-title-updated", (_e: any, title: string) => {
      const action = parseIndicatorAction(title);
      if (action === "stop") {
        this.callbacks.onStop();
        this.deactivate();
      } else if (action === "nav") {
        this.callbacks.onNavigate();
        this.hide();
      } else if (action === "pause") {
        // The button is not switched here: the plugin reports the new state
        // through setRecordingState once the pause has actually happened.
        this.callbacks.onPause();
      } else if (action === "resume") {
        this.callbacks.onResume();
      }
    });

    // Edge-snap on drag release
    this.floatWin.on("moved", () => {
      this._edgeSnap(remote);
    });

    // Clean up reference if window is closed externally. A late event from
    // an earlier window must not clear the reference to a newer one, which
    // would then never be closed or updated.
    const openedWin = this.floatWin;
    this.floatWin.on("closed", () => {
      if (this.floatWin !== openedWin) return;
      this.floatWin = null;
      this.isVisible = false;
      this.isLoaded = false;
    });
  }

  /** Switch the open window's pause/resume button to the stored state. */
  private _applyToggle(): void {
    if (!this.floatWin || !this.isLoaded) return;
    try {
      const done = this.floatWin.webContents.executeJavaScript(buildToggleScript(this.toggle));
      // The window can close while the script is on its way. Nothing is lost:
      // the next window is built from the stored state.
      Promise.resolve(done).catch(() => undefined);
    } catch {
      // Window already destroyed; same reasoning as above.
    }
  }

  /** Snap window to nearest horizontal screen edge after drag. */
  private _edgeSnap(remote: any): void {
    if (!this.floatWin || !remote?.screen) return;
    try {
      const [x, y] = this.floatWin.getPosition();
      const [w] = this.floatWin.getSize();
      const display = remote.screen.getDisplayNearestPoint({ x, y });
      const area = display.workArea;
      const midpoint = area.x + area.width / 2;
      const snappedX = (x + w / 2) < midpoint
        ? area.x + EDGE_MARGIN
        : area.x + area.width - w - EDGE_MARGIN;
      this.floatWin.setPosition(snappedX, y);
    } catch {
      // Screen API issue; skip snapping
    }
  }

  /** Calculate initial position based on configured placement. */
  private _calculatePosition(remote: any): { x: number; y: number } {
    let screenWidth = 1920;
    let screenHeight = 1080;
    let originX = 0;
    let originY = 0;

    try {
      if (remote?.screen) {
        const display = remote.screen.getPrimaryDisplay();
        const workArea = display.workArea;
        screenWidth = workArea.width;
        screenHeight = workArea.height;
        originX = workArea.x;
        originY = workArea.y;
      }
    } catch {
      // Fall through to defaults
    }

    return indicatorWindowPosition(
      this.position,
      { x: originX, y: originY, width: screenWidth, height: screenHeight },
      { width: WIN_WIDTH, height: WIN_HEIGHT },
      EDGE_MARGIN,
    );
  }

  /** Close and destroy the float window. */
  private _destroyWindow(): void {
    if (this.floatWin) {
      try {
        this.floatWin.close();
      } catch {
        // Window may already be closed
      }
      this.floatWin = null;
    }
    this.isLoaded = false;
  }
}
