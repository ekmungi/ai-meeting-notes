/**
 * Tests for the order of path suggestions in the settings.
 */

import { describe, expect, it } from "vitest";
import { rankPathMatches } from "./suggest-rank";

/** Build the minimal item the ranking needs from a vault path. */
const item = (path: string): { path: string } => ({ path });

/** Paths of the ranked items, in order. */
const ranked = (paths: string[], query: string): string[] =>
  rankPathMatches(paths.map(item), query).map((i) => i.path);

describe("rankPathMatches", () => {
  it("drops items whose path does not contain the typed text", () => {
    expect(ranked(["Projects/Plan.md", "Templates/Meeting.md"], "meeting")).toEqual([
      "Templates/Meeting.md",
    ]);
  });

  it("matches without regard to upper and lower case", () => {
    expect(ranked(["Templates/Meeting Note Template.md"], "MEETING note")).toEqual([
      "Templates/Meeting Note Template.md",
    ]);
  });

  it("puts a match in the item's own name before a match only in a folder name", () => {
    const paths = [
      "Projects/Meeting Notes App/decisions/One.md",
      "Projects/Meeting Notes App/decisions/Two.md",
      "Templates/Meetings/Meeting Note Template.md",
    ];
    expect(ranked(paths, "Meeting Note")[0]).toBe("Templates/Meetings/Meeting Note Template.md");
  });

  it("puts a name that starts with the typed text before a name that only contains it", () => {
    const paths = [
      "Projects/Meeting Notes App/My Meeting Notes App.md",
      "Templates/Meetings/Meeting Note Template.md",
    ];
    expect(ranked(paths, "Meeting Note")).toEqual([
      "Templates/Meetings/Meeting Note Template.md",
      "Projects/Meeting Notes App/My Meeting Notes App.md",
    ]);
  });

  it("keeps the template within the first results when a folder name matches many notes", () => {
    const others = Array.from({ length: 150 }, (_, i) => `Projects/Meeting Notes App/pages/Page ${i}.md`);
    const result = ranked([...others, "Templates/Meetings/Meeting Note Template.md"], "Meeting Note");
    expect(result).toHaveLength(151);
    expect(result[0]).toBe("Templates/Meetings/Meeting Note Template.md");
  });

  it("orders items of the same rank by path", () => {
    expect(ranked(["b/Meeting.md", "a/Meeting.md", "c/Meeting.md"], "meeting")).toEqual([
      "a/Meeting.md",
      "b/Meeting.md",
      "c/Meeting.md",
    ]);
  });

  it("ranks a folder by its own name as well", () => {
    const paths = ["Archive/Templates/Old.md", "Resources/Templates"];
    expect(ranked(paths, "templates")).toEqual(["Resources/Templates", "Archive/Templates/Old.md"]);
  });

  it("still finds an item when the typed text spans a folder and a name", () => {
    expect(ranked(["Templates/Meetings/Meeting Note Template.md", "Other.md"], "Meetings/Meeting")).toEqual([
      "Templates/Meetings/Meeting Note Template.md",
    ]);
  });

  it("returns every item in path order when nothing is typed", () => {
    expect(ranked(["b.md", "a/c.md", "a.md"], "")).toEqual(["a.md", "a/c.md", "b.md"]);
  });

  it("does not change the list it was given", () => {
    const items = [item("b/Meeting.md"), item("a/Meeting.md")];
    rankPathMatches(items, "meeting");
    expect(items.map((i) => i.path)).toEqual(["b/Meeting.md", "a/Meeting.md"]);
  });
});
