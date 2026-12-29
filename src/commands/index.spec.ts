import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import type { BrowserContext, Page } from "playwright";
import { ux } from "@oclif/core";
import { Paparazzi } from "./index.js";
import { PaparazziProps } from "../lib/PaparazziProps.js";
import SetQueue from "../lib/SetQueue.js";

const { screenshotMock, addLinksMock } = vi.hoisted(() => ({
  screenshotMock: vi.fn(),
  addLinksMock: vi.fn(),
}));

vi.mock("../lib/index.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/index.js")>();
  return {
    ...actual,
    screenshot: screenshotMock,
    addLinks: addLinksMock,
  };
});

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

function createCommand(): Paparazzi {
  return new Paparazzi([], {} as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(ux.action, "start").mockImplementation(() => undefined as never);
  vi.spyOn(ux.action, "stop").mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("takeScreenshots()", () => {
  it("replaces the page after a failed snapshot and continues with accurate counts", async () => {
    const command = createCommand();
    const page = mock<Page>();
    const freshPage = mock<Page>();
    const context = mock<BrowserContext>();
    context.newPage.mockResolvedValue(freshPage);
    Object.assign(command, { context });

    const warnSpy = vi.spyOn(command, "warn").mockImplementation((input) => input);

    screenshotMock
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("net::ERR_CONNECTION_REFUSED"))
      .mockResolvedValueOnce(undefined);
    addLinksMock.mockResolvedValue(undefined);

    const q = new SetQueue<string>();
    q.push("http://example.com/one");
    q.push("http://example.com/dead");
    q.push("http://example.com/two");

    const result = await command.takeScreenshots(q, page, defaultConfig, ["example.com"]);

    expect(result).toEqual({ snapped: 2, failed: 1, page: freshPage });
    expect(page.close).toHaveBeenCalledTimes(1);
    expect(context.newPage).toHaveBeenCalledTimes(1);
    expect(screenshotMock).toHaveBeenCalledTimes(3);
    expect(screenshotMock.mock.calls[2][0].page).toBe(freshPage);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Failed to snap http://example.com/dead"));
    expect(warnSpy).toHaveBeenCalledWith("1 page(s) could not be snapped");
  });

  it("keeps the current page when no pages fail", async () => {
    const command = createCommand();
    const page = mock<Page>();
    const context = mock<BrowserContext>();
    Object.assign(command, { context });
    vi.spyOn(command, "warn").mockImplementation((input) => input);

    screenshotMock.mockResolvedValue(undefined);
    addLinksMock.mockResolvedValue(undefined);

    const q = new SetQueue<string>();
    q.push("http://example.com/one");
    q.push("http://example.com/two");

    const result = await command.takeScreenshots(q, page, defaultConfig, ["example.com"]);

    expect(result).toEqual({ snapped: 2, failed: 0, page });
    expect(page.close).not.toHaveBeenCalled();
    expect(context.newPage).not.toHaveBeenCalled();
  });

  it("counts a saved screenshot even when link discovery fails", async () => {
    const command = createCommand();
    const page = mock<Page>();
    const freshPage = mock<Page>();
    const context = mock<BrowserContext>();
    context.newPage.mockResolvedValue(freshPage);
    Object.assign(command, { context });
    vi.spyOn(command, "warn").mockImplementation((input) => input);

    screenshotMock.mockResolvedValue(undefined);
    addLinksMock.mockRejectedValueOnce(new Error("page was destroyed"));

    const q = new SetQueue<string>();
    q.push("http://example.com/one");

    const result = await command.takeScreenshots(q, page, defaultConfig, ["example.com"]);

    expect(result).toEqual({ snapped: 1, failed: 1, page: freshPage });
  });
});

describe("run()", () => {
  const originalExitCode = process.exitCode;
  let output: string | undefined;

  afterEach(() => {
    process.exitCode = originalExitCode;
    if (output) {
      fs.rmSync(output, { recursive: true, force: true });
      output = undefined;
    }
  });

  function mockRun(command: Paparazzi, result: { snapped: number; failed: number; page: Page }) {
    output = fs.mkdtempSync(path.join(os.tmpdir(), "paparazzi-test-"));
    const flags = { ...defaultConfig, output };
    vi.spyOn(command, "parse").mockResolvedValue({ flags, argv: ["http://example.com/"], args: {}, raw: [] } as never);
    vi.spyOn(command, "setupDevice").mockResolvedValue(undefined);
    vi.spyOn(command, "setupPage").mockResolvedValue(result.page);
    vi.spyOn(command, "takeScreenshots").mockResolvedValue(result);
    vi.spyOn(console, "log").mockImplementation(() => {});
    return vi.spyOn(command, "log").mockImplementation(() => {});
  }

  it("sets a non-zero exit code and reports failed pages", async () => {
    const command = createCommand();
    const page = mock<Page>();
    const logSpy = mockRun(command, { snapped: 1, failed: 2, page });

    process.exitCode = undefined;
    await command.run();

    expect(logSpy).toHaveBeenCalledWith("Finished taking 1 snaps (2 failed)");
    expect(process.exitCode).toBe(1);
    expect(page.close).toHaveBeenCalled();
  });

  it("leaves the exit code untouched when all pages succeed", async () => {
    const command = createCommand();
    const page = mock<Page>();
    const logSpy = mockRun(command, { snapped: 2, failed: 0, page });

    process.exitCode = undefined;
    await command.run();

    expect(logSpy).toHaveBeenCalledWith("Finished taking 2 snaps");
    expect(process.exitCode).toBeUndefined();
  });
});
