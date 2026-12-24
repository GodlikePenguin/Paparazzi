import { describe, expect, it, beforeEach, vi } from "vitest";
import { mock, MockProxy } from "vitest-mock-extended";
import type { Page, Response } from "playwright";
import { addLinks, normalizeUrl, screenshot } from "./lib.js"
import { PaparazziProps } from "./PaparazziProps.js";
import SetQueue from "./SetQueue.js";

const defaultConfig: PaparazziProps = {
  output: "./images",
  width: 1920,
  height: 1080,
  scale: 1,
  delay: 0,
  "full-page": false,
  "allow-all-hosts": false,
  "list-devices": false,
  "user-agent": undefined,
  device: undefined,
  "ignore-anchors": false
};

describe("screenshot()", () => {
  it("should call goto(), waitFor() and screenshot() on the page argument", async () => {
    const page = mock<Page>();
    const url = "fake/url";

    await screenshot({
      page: page,
      url: url,
      baseProps: defaultConfig
    });

    expect(page.goto).toHaveBeenCalledWith(url);
    expect(page.waitForTimeout).toHaveBeenCalledWith(defaultConfig.delay);
    expect(page.screenshot).toHaveBeenCalledTimes(1);
  })

  it("should throw without taking a screenshot when the response is an HTTP error", async () => {
    const page = mock<Page>();
    const response = mock<Response>();
    response.status.mockReturnValue(404);
    page.goto.mockResolvedValue(response);

    await expect(screenshot({
      page: page,
      url: "https://example.com/missing",
      baseProps: defaultConfig
    })).rejects.toThrow("HTTP 404");

    expect(page.screenshot).not.toHaveBeenCalled();
  })

  it("should snapshot pages that respond successfully", async () => {
    const page = mock<Page>();
    const response = mock<Response>();
    response.status.mockReturnValue(200);
    page.goto.mockResolvedValue(response);

    await screenshot({
      page: page,
      url: "https://example.com/",
      baseProps: defaultConfig
    });

    expect(page.screenshot).toHaveBeenCalledTimes(1);
  })
});

describe("normalizeUrl()", () => {
  it("should add https:// when no protocol is provided", () => {
    expect(normalizeUrl("example.com")).toEqual("https://example.com/");
  })

  it("should preserve http://", () => {
    expect(normalizeUrl("http://example.com/path")).toEqual("http://example.com/path");
  })

  it("should default protocol-less local hosts to http", () => {
    expect(normalizeUrl("localhost:8080/page")).toEqual("http://localhost:8080/page");
    expect(normalizeUrl("127.0.0.1:8765/page")).toEqual("http://127.0.0.1:8765/page");
    expect(normalizeUrl("[::1]:8080/page")).toEqual("http://[::1]:8080/page");
    expect(normalizeUrl("dev.local:3000/page")).toEqual("http://dev.local:3000/page");
  })

  it("should keep https for protocol-less non-local hosts", () => {
    expect(normalizeUrl("example.com:8080/page")).toEqual("https://example.com:8080/page");
  })

  it("should reject unsupported protocols", () => {
    expect(() => normalizeUrl("ftp://example.com")).toThrow();
  })

  it("should reject empty input", () => {
    expect(() => normalizeUrl("   ")).toThrow();
  })
});

describe("addLinks()", () => {
  let setQueue: MockProxy<SetQueue<string>>;
  let page: MockProxy<Page>;
  const linksToScrape = ["http://example.com", "http://example.com/another", "http://example.com/another#anchor"];

  beforeEach(() => {
    vi.clearAllMocks();
    setQueue = mock<SetQueue<string>>();
    page = mock<Page>();
  })

  it("should add scraped links to the queue", async () => {
    page.$$eval.mockResolvedValue(linksToScrape);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: [
        "example.com"
      ],
      baseProps: defaultConfig
    })

    for (const link of linksToScrape) {
      expect(setQueue.push).toHaveBeenCalledWith(link);
    }
  })

  it("should not add links if they are not in allowedHosts", async () => {
    page.$$eval.mockResolvedValue(linksToScrape);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: [
        "differentExample.com"
      ],
      baseProps: defaultConfig
    })

    expect(setQueue.push).not.toHaveBeenCalled();
  })

  it("should add links regardless of host if allowAllHosts is true", async () => {
    page.$$eval.mockResolvedValue(linksToScrape);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: [
        "differentExample.com"
      ],
      baseProps: {
        ...defaultConfig,
        "allow-all-hosts": true
      }
    })

    for (const link of linksToScrape) {
      expect(setQueue.push).toHaveBeenCalledWith(link);
    }
  })

  it("should strip hashes from links before adding to the queue when ignoreAnchors is true", async () => {
    page.$$eval.mockResolvedValue(linksToScrape);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: [
        "example.com"
      ],
      baseProps: {
        ...defaultConfig,
        "ignore-anchors": true
      }
    })

    expect(setQueue.push).toHaveBeenCalledTimes(3);
    expect(setQueue.push).toHaveBeenNthCalledWith(1, "http://example.com");
    expect(setQueue.push).toHaveBeenNthCalledWith(2, "http://example.com/another");
    expect(setQueue.push).toHaveBeenNthCalledWith(3, "http://example.com/another");
  })

  it("should strip bare trailing and nested hashes when ignoreAnchors is true", async () => {
    page.$$eval.mockResolvedValue([
      "http://example.com/page#",
      "http://example.com/page#a#b"
    ]);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: ["example.com"],
      baseProps: {
        ...defaultConfig,
        "ignore-anchors": true
      }
    })

    expect(setQueue.push).toHaveBeenNthCalledWith(1, "http://example.com/page");
    expect(setQueue.push).toHaveBeenNthCalledWith(2, "http://example.com/page");
  })

  it("should skip non-http(s) links even when allowAllHosts is true", async () => {
    page.$$eval.mockResolvedValue([
      "mailto:someone@example.com",
      "tel:12345",
      "javascript:void(0)",
      "http://example.com"
    ]);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: [],
      baseProps: {
        ...defaultConfig,
        "allow-all-hosts": true
      }
    })

    expect(setQueue.push).toHaveBeenCalledTimes(1);
    expect(setQueue.push).toHaveBeenCalledWith("http://example.com");
  })

  it("should match allowed hosts ignoring www.", async () => {
    page.$$eval.mockResolvedValue(["https://www.example.com/page"]);

    await addLinks({
      page: page,
      queue: setQueue,
      allowedHosts: ["example.com"],
      baseProps: defaultConfig
    })

    expect(setQueue.push).toHaveBeenCalledWith("https://www.example.com/page");
  })
})
