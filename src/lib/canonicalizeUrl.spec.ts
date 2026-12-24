import { describe, expect, it } from "vitest";
import { canonicalizeUrl } from "./lib.js";

describe("canonicalizeUrl()", () => {
  it("removes trailing slashes from non-root paths", () => {
    expect(canonicalizeUrl("https://example.com/page/")).toEqual("https://example.com/page");
    expect(canonicalizeUrl("https://example.com/a/b///")).toEqual("https://example.com/a/b");
  });

  it("keeps the root path slash", () => {
    expect(canonicalizeUrl("https://example.com/")).toEqual("https://example.com/");
    expect(canonicalizeUrl("https://example.com")).toEqual("https://example.com/");
  });

  it("collapses duplicate slashes in the path", () => {
    expect(canonicalizeUrl("https://example.com/a//b")).toEqual("https://example.com/a/b");
  });

  it("normalizes host casing and removes default ports", () => {
    expect(canonicalizeUrl("https://EXAMPLE.com:443/page")).toEqual("https://example.com/page");
    expect(canonicalizeUrl("http://example.com:80/page")).toEqual("http://example.com/page");
  });

  it("preserves query strings and anchors", () => {
    expect(canonicalizeUrl("https://example.com/page/?a=1#team")).toEqual("https://example.com/page?a=1#team");
  });
});
