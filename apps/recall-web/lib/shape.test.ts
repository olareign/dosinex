import { describe, expect, it } from "vitest";
import { readShape, within } from "./shape";

describe("the size of the script card", () => {
  it("is kept within reason", () => {
    expect(within({ w: 10, h: 10 })).toEqual({ w: 260, h: 130 });
    expect(within({ w: 900.4, h: 300 })).toEqual({ w: 900, h: 300 });
  });
  it("reads what was kept, and starts afresh when that is damaged", () => {
    expect(readShape('{"w":600,"h":320}')).toEqual({ w: 600, h: 320 });
    for (const bad of [null, "", "{", '{"w":"wide","h":2}', "[]"]) expect(readShape(bad), String(bad)).toBeNull();
  });
});
