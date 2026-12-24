// src/shared/indicator-actions.test.ts
// The floating panel runs in its own window and can only signal the plugin
// through its title, so the title parsing and the button choice are the two
// places where a mistake would stop or pause the wrong thing.
import { describe, expect, it } from "vitest";
import {
  indicatorActionTitle,
  indicatorWindowPosition,
  parseIndicatorAction,
  toggleButtonFor,
} from "./indicator-actions";

describe("parseIndicatorAction", () => {
  it("reads each of the four panel actions", () => {
    expect(parseIndicatorAction("action:stop")).toBe("stop");
    expect(parseIndicatorAction("action:nav")).toBe("nav");
    expect(parseIndicatorAction("action:pause")).toBe("pause");
    expect(parseIndicatorAction("action:resume")).toBe("resume");
  });

  // A repeated click sets a title that differs only in its counter, because the
  // window reports a title only when it changes.
  it("ignores a numeric click counter after the action", () => {
    expect(parseIndicatorAction("action:pause:1")).toBe("pause");
    expect(parseIndicatorAction("action:resume:42")).toBe("resume");
  });

  it("is null for the page's resting title", () => {
    expect(parseIndicatorAction("float")).toBeNull();
  });

  it("is null for an unknown action or a malformed title", () => {
    expect(parseIndicatorAction("action:delete")).toBeNull();
    expect(parseIndicatorAction("action:")).toBeNull();
    expect(parseIndicatorAction("action:pause:")).toBeNull();
    expect(parseIndicatorAction("action:pause:abc")).toBeNull();
    expect(parseIndicatorAction(" action:stop")).toBeNull();
    expect(parseIndicatorAction("ACTION:STOP")).toBeNull();
    expect(parseIndicatorAction("")).toBeNull();
  });

  // Names inherited from Object.prototype must not pass as actions.
  it("is null for an inherited property name", () => {
    expect(parseIndicatorAction("action:constructor")).toBeNull();
    expect(parseIndicatorAction("action:toString")).toBeNull();
  });
});

describe("indicatorActionTitle", () => {
  it("builds a title the parser reads back", () => {
    for (const action of ["stop", "nav", "pause", "resume"] as const) {
      expect(parseIndicatorAction(indicatorActionTitle(action))).toBe(action);
    }
  });

  // The panel appends ":" and a counter to this title for the pause/resume
  // button, so the title itself must not already end in a counter.
  it("still reads back with the panel's click counter appended", () => {
    expect(parseIndicatorAction(`${indicatorActionTitle("pause")}:1`)).toBe("pause");
    expect(parseIndicatorAction(`${indicatorActionTitle("pause")}:2`)).toBe("pause");
  });
});

describe("toggleButtonFor", () => {
  it("offers pause while recording", () => {
    expect(toggleButtonFor("recording")).toEqual({
      action: "pause",
      title: "Pause recording",
    });
  });

  it("offers resume while paused", () => {
    expect(toggleButtonFor("paused")).toEqual({
      action: "resume",
      title: "Resume recording",
    });
  });

  // The panel is only shown while recording or paused; in every other state
  // there is nothing to pause or resume, so no button is described.
  it("is null when there is no recording to pause or resume", () => {
    expect(toggleButtonFor("idle")).toBeNull();
    expect(toggleButtonFor("starting")).toBeNull();
    expect(toggleButtonFor("stopping")).toBeNull();
    expect(toggleButtonFor("something-else")).toBeNull();
  });
});

describe("indicatorWindowPosition", () => {
  const size = { width: 58, height: 172 };
  const margin = 4;
  const positions = ["top-right", "center-right", "bottom-left"] as const;

  /** True when the whole window rectangle lies inside the work area. */
  const fits = (
    pos: { x: number; y: number },
    area: { x: number; y: number; width: number; height: number },
  ): boolean =>
    pos.x >= area.x &&
    pos.y >= area.y &&
    pos.x + size.width <= area.x + area.width &&
    pos.y + size.height <= area.y + area.height;

  it("places the whole window on screen for every setting", () => {
    const area = { x: 0, y: 0, width: 1920, height: 1040 };
    for (const position of positions) {
      expect(fits(indicatorWindowPosition(position, area, size, margin), area)).toBe(true);
    }
  });

  // A taskbar on the left or top, or a second monitor, moves the work area's
  // origin away from zero.
  it("respects a work area that does not start at the origin", () => {
    const area = { x: 1920, y: 40, width: 1280, height: 680 };
    for (const position of positions) {
      expect(fits(indicatorWindowPosition(position, area, size, margin), area)).toBe(true);
    }
  });

  it("puts each setting at its named edge", () => {
    const area = { x: 0, y: 0, width: 1000, height: 800 };
    expect(indicatorWindowPosition("top-right", area, size, margin)).toEqual({ x: 938, y: 4 });
    expect(indicatorWindowPosition("center-right", area, size, margin)).toEqual({ x: 938, y: 314 });
    expect(indicatorWindowPosition("bottom-left", area, size, margin)).toEqual({ x: 4, y: 624 });
  });

  it("falls back to center-right for an unknown setting", () => {
    const area = { x: 0, y: 0, width: 1000, height: 800 };
    expect(indicatorWindowPosition("nowhere" as never, area, size, margin)).toEqual({
      x: 938,
      y: 314,
    });
  });

  it("does not change the work area or size it is given", () => {
    const area = Object.freeze({ x: 0, y: 0, width: 1000, height: 800 });
    const frozenSize = Object.freeze({ ...size });
    expect(() => indicatorWindowPosition("top-right", area, frozenSize, margin)).not.toThrow();
  });
});
