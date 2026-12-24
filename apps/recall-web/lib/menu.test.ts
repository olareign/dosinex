import { expect, it } from "vitest";
import { isHere } from "./menu";

const MENU = ["/home", "/practice", "/cues", "/memory", "/memory?state=kept&kind=story", "/memory/add", "/memory/cv"];
const here = (path: string, state: string | null = null, kind: string | null = null) =>
  MENU.filter((href) => isHere(href, { path, state, kind }));

it("marks exactly one entry for every page", () => {
  expect(here("/home")).toEqual(["/home"]);
  expect(here("/practice/some-id")).toEqual(["/practice"]);
  expect(here("/memory")).toEqual(["/memory"]);
  expect(here("/memory", "waiting", "story")).toEqual(["/memory"]);
  expect(here("/memory", "kept", "story")).toEqual(["/memory?state=kept&kind=story"]);
  expect(here("/memory/add")).toEqual(["/memory/add"]);
  expect(here("/memory/cv")).toEqual(["/memory/cv"]);
});
