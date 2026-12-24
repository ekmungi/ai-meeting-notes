// Tests for the pure rules behind "add a new stakeholder" in the participants
// picker: when to offer it, what the file is called, and what the note holds.
import { describe, expect, it } from "vitest";
import { buildStakeholderContent, shouldOfferAdd, stakeholderFileName } from "./stakeholder-create";

describe("shouldOfferAdd", () => {
  const existing = ["Jan Smit", "Mira Okafor"];

  it("does not offer for an empty or whitespace-only query", () => {
    expect(shouldOfferAdd("", existing)).toBe(false);
    expect(shouldOfferAdd("   ", existing)).toBe(false);
  });

  it("does not offer when a stakeholder has that exact name", () => {
    expect(shouldOfferAdd("Jan Smit", existing)).toBe(false);
  });

  it("does not offer when the name differs only in capitals", () => {
    expect(shouldOfferAdd("jan SMIT", existing)).toBe(false);
    expect(shouldOfferAdd("  JAN smit  ", existing)).toBe(false);
  });

  it("offers when the query is only a partial match", () => {
    expect(shouldOfferAdd("Jan", existing)).toBe(true);
    expect(shouldOfferAdd("Smit", existing)).toBe(true);
  });

  it("offers when nothing matches, including in an empty folder", () => {
    expect(shouldOfferAdd("Tess Varga", existing)).toBe(true);
    expect(shouldOfferAdd("Tess Varga", [])).toBe(true);
  });

  it("does not offer when the query leaves no usable file name", () => {
    expect(shouldOfferAdd("///", existing)).toBe(false);
    expect(shouldOfferAdd(' ?*" ', existing)).toBe(false);
  });

  it("does not offer when the cleaned-up name already exists", () => {
    // "Jan   Smit" would be saved as "Jan Smit", which is already there.
    expect(shouldOfferAdd("Jan   Smit", existing)).toBe(false);
  });

  it("does not change the list it is given", () => {
    const names = ["Jan Smit"];
    shouldOfferAdd("Tess", names);
    expect(names).toEqual(["Jan Smit"]);
  });
});

describe("stakeholderFileName", () => {
  it("keeps an ordinary name and trims it", () => {
    expect(stakeholderFileName("  Jan Smit  ")).toBe("Jan Smit");
  });

  it("takes out characters Windows does not allow in a file name", () => {
    // The shared sanitizer puts a hyphen where an illegal character stood.
    expect(stakeholderFileName("Jan/Smit")).toBe("Jan-Smit");
    expect(stakeholderFileName("Jan: Smit?")).toBe("Jan- Smit");
    expect(stakeholderFileName('Jan <"Smit">')).not.toMatch(/[<>:"/\\|?*]/);
  });

  it("collapses runs of spaces, tabs and line breaks into one space", () => {
    expect(stakeholderFileName("Jan    Smit")).toBe("Jan Smit");
    expect(stakeholderFileName("Jan \t\n Smit")).toBe("Jan Smit");
  });

  it("returns an empty string when nothing usable remains", () => {
    expect(stakeholderFileName("")).toBe("");
    expect(stakeholderFileName("   ")).toBe("");
    expect(stakeholderFileName("\\/:*?")).toBe("");
  });
});

describe("buildStakeholderContent", () => {
  const date = "2026-03-09";

  it("returns an empty note when there is no template", () => {
    expect(buildStakeholderContent(null, "Jan Smit", date)).toBe("");
  });

  it("returns the template text unchanged when it has no placeholders", () => {
    expect(buildStakeholderContent("## Notes\n", "Jan Smit", date)).toBe("## Notes\n");
  });

  it("replaces {{name}} with the name", () => {
    expect(buildStakeholderContent("# {{name}}", "Jan Smit", date)).toBe("# Jan Smit");
  });

  it("replaces {{title}} with the name", () => {
    expect(buildStakeholderContent("# {{title}}", "Jan Smit", date)).toBe("# Jan Smit");
  });

  it("replaces {{date}} with the given date", () => {
    expect(buildStakeholderContent("Added {{date}}", "Jan Smit", date)).toBe("Added 2026-03-09");
  });

  it("replaces every occurrence of each placeholder", () => {
    const tpl = "{{name}} / {{name}} / {{title}} / {{date}} / {{date}}";
    expect(buildStakeholderContent(tpl, "Jan Smit", date))
      .toBe("Jan Smit / Jan Smit / Jan Smit / 2026-03-09 / 2026-03-09");
  });

  it("inserts a name holding a dollar sign literally", () => {
    // "$&" is a replacement pattern in String.replace; it must not be expanded.
    expect(buildStakeholderContent("# {{name}}", "Jan $& Smit", date)).toBe("# Jan $& Smit");
  });

  it("sets the name frontmatter field when the template has one", () => {
    const tpl = "---\ntype: person\nname:\nrole:\n---\n\n# {{name}}\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date))
      .toBe('---\ntype: person\nname: "Jan Smit"\nrole:\n---\n\n# Jan Smit\n');
  });

  it("overwrites a value already in the name field", () => {
    const tpl = "---\nname: Someone Else\n---\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date)).toBe('---\nname: "Jan Smit"\n---\n');
  });

  it("never adds a name field the template does not have", () => {
    const tpl = "---\ntype: person\nfull-name:\n---\n\nBody\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date)).toBe(tpl);
  });

  it("leaves a name: line in the body alone", () => {
    const tpl = "---\ntype: person\n---\nname: keep me\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date)).toBe(tpl);
  });

  it("leaves a nested name key alone", () => {
    const tpl = "---\ncompany:\n  name: Acme\n---\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date)).toBe(tpl);
  });

  it("leaves text without frontmatter alone apart from placeholders", () => {
    expect(buildStakeholderContent("name: x\n{{date}}", "Jan Smit", date)).toBe("name: x\n2026-03-09");
  });

  it("leaves an unclosed frontmatter block alone", () => {
    const tpl = "---\nname:\nno closing line\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date)).toBe(tpl);
  });

  it("keeps Windows line endings when setting the name field", () => {
    const tpl = "---\r\nname:\r\n---\r\nBody\r\n";
    expect(buildStakeholderContent(tpl, "Jan Smit", date)).toBe('---\r\nname: "Jan Smit"\r\n---\r\nBody\r\n');
  });

  it("escapes quotes and backslashes in the name field value", () => {
    const tpl = "---\nname:\n---\n";
    expect(buildStakeholderContent(tpl, 'Jan "JS" \\ Smit', date))
      .toBe('---\nname: "Jan \\"JS\\" \\\\ Smit"\n---\n');
  });
});

describe("link-safe names and single-pass placeholders", () => {
  // The meeting note links a participant as [[name]]; "#", "^" and brackets
  // would turn that into a link to a heading, a block or nothing.
  it("drops characters that would break the link to the new note", () => {
    expect(stakeholderFileName("Jan #2 [ext] ^a")).toBe("Jan 2 ext a");
  });

  it("drops leading dots, which would create a hidden file", () => {
    expect(stakeholderFileName(".hidden")).toBe("hidden");
    expect(stakeholderFileName("..")).toBe("");
  });

  it("does not rewrite a placeholder that is part of the name", () => {
    expect(buildStakeholderContent("# {{name}} on {{date}}", "Q4 {{date}} review", "2026-01-02"))
      .toBe("# Q4 {{date}} review on 2026-01-02");
  });
});
