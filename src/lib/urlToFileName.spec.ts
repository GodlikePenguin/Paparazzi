import { describe, expect, it } from "vitest";
import { urlToFileName } from "./lib.js";

describe("urlToFileName()", () => {
  it("should generate different names for URLs that collide after replacing slashes", () => {
    const a = urlToFileName("https://example.com/a/b");
    const b = urlToFileName("https://example.com/a_b");
    expect(a).not.toEqual(b);
  })

  it("should only contain safe file name characters", () => {
    const name = urlToFileName("https://example.com/a?x=1&y=2#frag");
    expect(name).toMatch(/^[a-zA-Z0-9._-]+$/);
  })

  it("should be deterministic", () => {
    expect(urlToFileName("https://example.com/a")).toEqual(urlToFileName("https://example.com/a"));
  })
})
