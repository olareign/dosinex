import { describe, expect, it } from "vitest";
import { mayBeQuestion } from "./call.js";
import { CODE_LANGUAGES, languageName, languagesFor, SAMPLE_CODE, showIn, versions } from "./code.js";

const js = { language: "JavaScript", text: "a" };
const py = { language: "Python", text: "b" };

describe("code in another language", () => {
  it("knows a language by its other names", () => {
    for (const [said, name] of [
      ["python3", "Python"],
      ["Python 3.12", "Python"],
      ["js", "JavaScript"],
      ["JavaScript (ES6)", "JavaScript"],
      ["Node.js", "JavaScript"],
      ["C++17", "C++"],
      ["cpp", "C++"],
      ["Golang", "Go"],
      ["c", "c"],
      ["SQL", "SQL"],
    ])
      expect(languageName(said!), said).toBe(name);
  });
  it("switches back and forth and keeps every version", () => {
    const code = { ...js, others: [py] };
    expect(showIn(code, "Python")).toEqual({ ...py, others: [js] });
    expect(showIn(showIn(code, "Python")!, "JavaScript")).toEqual(code);
    expect(showIn(js, "Python")).toBeNull();
    expect(versions(js)).toEqual([js]);
  });
  it("offers the usual ones and those already written, always in the same order", () => {
    expect(languagesFor(js).near).toEqual(["JavaScript", "Python", "Java"]);
    const rust = { language: "Rust", text: "c", others: [js] };
    expect(languagesFor(rust).near).toEqual(["JavaScript", "Python", "Java", "Rust"]);
    expect(languageName("sql")).toBe("SQL");
    expect(languagesFor({ language: "SQL", text: "d" })).toEqual({ near: ["SQL"], more: [] });
    expect(languagesFor(rust).more).not.toContain("Rust");
    const { near, more } = languagesFor(js);
    expect([...near, ...more]).toEqual([...CODE_LANGUAGES]);
  });
  it("has the sample exercise in every language", () => {
    expect(new Set(Object.values(SAMPLE_CODE)).size).toBe(CODE_LANGUAGES.length);
  });
  it("hears a wish for another language as a question", () => {
    for (const yes of [
      "Please change it to JavaScript",
      "now do it in C++ please",
      "Okay, solve this one using C# then",
    ])
      expect(mayBeQuestion(yes), yes).toBe(true);
    for (const no of ["I have used Python for years", "we do a lot of javanese cooking"])
      expect(mayBeQuestion(no), no).toBe(false);
  });
});
