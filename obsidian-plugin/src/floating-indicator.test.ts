// src/floating-indicator.test.ts
// The panel's markup and scripts are plain strings run in another window, so a
// typo in an element id or a title would only show up as a dead button.
import { describe, expect, it } from "vitest";
import { buildClickScript, buildFloatHtml, buildToggleScript } from "./floating-indicator";
import { PAUSE_BUTTON, RESUME_BUTTON } from "./shared/indicator-actions";

describe("buildFloatHtml", () => {
  it("lists pause/resume, then stop, then back to Obsidian", () => {
    const html = buildFloatHtml(PAUSE_BUTTON);
    const toggle = html.indexOf('id="toggle"');
    const stop = html.indexOf('id="stop"');
    const nav = html.indexOf('id="nav"');
    expect(toggle).toBeGreaterThan(-1);
    expect(stop).toBeGreaterThan(toggle);
    expect(nav).toBeGreaterThan(stop);
  });

  it("opens with the pause button while recording", () => {
    const html = buildFloatHtml(PAUSE_BUTTON);
    expect(html).toContain('data-action="pause" title="Pause recording"');
  });

  it("opens with the resume button while paused", () => {
    const html = buildFloatHtml(RESUME_BUTTON);
    expect(html).toContain('data-action="resume" title="Resume recording"');
  });

  it("keeps the stop and back buttons' tooltips", () => {
    const html = buildFloatHtml(PAUSE_BUTTON);
    expect(html).toContain('title="Stop recording"');
    expect(html).toContain('title="Back to Obsidian"');
  });

  // The panel must work offline and from a data: URL.
  it("loads nothing from outside the page", () => {
    const html = buildFloatHtml(PAUSE_BUTTON);
    expect(html).not.toMatch(/https?:|src=|href=|url\(/);
  });
});

describe("buildClickScript", () => {
  it("signals each action with the title the plugin listens for", () => {
    const script = buildClickScript();
    expect(script).toContain('"action:stop"');
    expect(script).toContain('"action:nav"');
    expect(script).toContain('"action:pause"');
    expect(script).toContain('"action:resume"');
  });

  it("wires all three buttons", () => {
    const script = buildClickScript();
    for (const id of ["stop", "nav", "toggle"]) {
      expect(script).toContain(`getElementById("${id}")`);
    }
  });
});

describe("buildToggleScript", () => {
  it("sets the button's action and tooltip for the paused state", () => {
    const script = buildToggleScript(RESUME_BUTTON);
    expect(script).toContain('toggle.dataset.action = "resume"');
    expect(script).toContain('toggle.title = "Resume recording"');
  });

  it("sets the button's action and tooltip for the recording state", () => {
    const script = buildToggleScript(PAUSE_BUTTON);
    expect(script).toContain('toggle.dataset.action = "pause"');
    expect(script).toContain('toggle.title = "Pause recording"');
  });
});
