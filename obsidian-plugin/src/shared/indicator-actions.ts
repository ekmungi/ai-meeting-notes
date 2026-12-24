// src/shared/indicator-actions.ts
// Decision logic for the floating recording panel: which action a window title
// stands for, what the pause/resume button offers, and where the window goes.
//
// The panel is a separate window with no access to the plugin, so a click is
// reported by changing the window's title. Pure so these decisions are testable
// without Electron; the window wiring lives in floating-indicator.ts.

/** An action the floating panel can ask the plugin to perform. */
export type IndicatorAction = "stop" | "nav" | "pause" | "resume";

/** What the pause/resume button offers in a given recording state. */
export interface ToggleButton {
  /** The action a click on the button asks for. */
  readonly action: "pause" | "resume";
  /** Tooltip shown on the button. */
  readonly title: string;
}

/** Top-left corner of a window, in screen pixels. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Width and height of a window, in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The usable part of a screen (without taskbar or dock), in screen pixels. */
export interface WorkArea extends Point, Size {}

/** Where the panel can be placed; mirrors the `floatingIndicatorPosition` setting. */
export type IndicatorPosition = "top-right" | "center-right" | "bottom-left";

/** The button shown while a recording is running. */
export const PAUSE_BUTTON: ToggleButton = Object.freeze({
  action: "pause",
  title: "Pause recording",
});

/** The button shown while a recording is paused. */
export const RESUME_BUTTON: ToggleButton = Object.freeze({
  action: "resume",
  title: "Resume recording",
});

/** Prefix that marks a window title as a click signal rather than a page title. */
const ACTION_PREFIX = "action:";

/** The only actions a title may carry; anything else is ignored. */
const KNOWN_ACTIONS: readonly IndicatorAction[] = ["stop", "nav", "pause", "resume"];

/**
 * Whole-title pattern: the prefix, an action word, and an optional numeric
 * click counter. Anchored so that surrounding text never passes as an action.
 */
const ACTION_TITLE = /^action:([a-z]+)(?::\d+)?$/;

/**
 * Read the action a panel window title stands for.
 *
 * @param title The window title reported by the panel.
 * @returns The action, or null when the title is not a click signal (the
 *   page's resting title, an unknown action, or a malformed string). Unknown
 *   input is never guessed at, because the actions stop or pause a recording.
 */
export function parseIndicatorAction(title: string): IndicatorAction | null {
  const match = ACTION_TITLE.exec(title);
  if (!match) return null;
  // Looked up in a list, not an object, so that inherited names such as
  // "constructor" cannot pass as actions.
  return KNOWN_ACTIONS.find((action) => action === match[1]) ?? null;
}

/**
 * Build the window title that signals an action.
 *
 * @param action The action to signal.
 * @returns The title string, readable by `parseIndicatorAction`. The panel may
 *   append ":" and a click counter: the window reports its title only when it
 *   changes, so a button that can be clicked twice in a row needs a different
 *   title each time.
 */
export function indicatorActionTitle(action: IndicatorAction): string {
  return `${ACTION_PREFIX}${action}`;
}

/**
 * Choose what the pause/resume button offers for a plugin state.
 *
 * @param state The plugin's recording state (idle, starting, recording,
 *   paused or stopping).
 * @returns The button's action and tooltip, or null in a state with nothing to
 *   pause or resume. The panel is hidden in those states, so null means "leave
 *   the button as it is".
 */
export function toggleButtonFor(state: string): ToggleButton | null {
  if (state === "recording") return PAUSE_BUTTON;
  if (state === "paused") return RESUME_BUTTON;
  return null;
}

/**
 * Calculate where the panel window opens for a placement setting.
 *
 * @param placement The configured placement.
 * @param area The work area of the screen the panel opens on.
 * @param size The panel window's size.
 * @param margin Gap kept between the window and the work area's edge.
 * @returns The window's top-left corner. An unknown placement falls back to
 *   center-right, so a stale or hand-edited setting still shows the panel.
 */
export function indicatorWindowPosition(
  placement: IndicatorPosition,
  area: WorkArea,
  size: Size,
  margin: number,
): Point {
  const rightX = area.x + area.width - size.width - margin;
  const centerRight: Point = {
    x: rightX,
    y: area.y + Math.floor((area.height - size.height) / 2),
  };

  switch (placement) {
    case "top-right":
      return { x: rightX, y: area.y + margin };
    case "bottom-left":
      return { x: area.x + margin, y: area.y + area.height - size.height - margin };
    case "center-right":
    default:
      return centerRight;
  }
}
