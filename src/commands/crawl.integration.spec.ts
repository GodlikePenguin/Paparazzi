import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { chromium, type Browser } from "playwright";
import { ux } from "@oclif/core";
import { Paparazzi } from "./index.js";
import { PaparazziProps } from "../lib/PaparazziProps.js";
import SetQueue from "../lib/SetQueue.js";

const defaultConfig: PaparazziProps = {
  output: "./images",
  width: 800,
  height: 600,
  scale: 1,
  delay: 0,
  "full-page": false,
  "allow-all-hosts": false,
  "list-devices": false,
  "user-agent": undefined,
  device: undefined,
  "ignore-anchors": false
};

async function getClosedPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as net.AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}

describe("crawl resilience (integration)", () => {
  let browser: Browser | undefined;
  let server: http.Server;
  let baseUrl: string;
  let output: string;
  let tempRoot: string | undefined;

  beforeAll(async () => {
    try {
      browser = await chromium.launch();
    } catch {
      browser = undefined;
    }

    const deadPort = await getClosedPort();
    server = http.createServer((req, res) => {
      if (req.url === "/cascade.html") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(`<h1>Cascade</h1>
          <a href="http://127.0.0.1:${deadPort}/dead">Dead</a>
          <a href="/fresh.html">Fresh</a>`);
      } else if (req.url === "/fresh.html") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end("<h1>Fresh</h1>");
      } else {
        res.writeHead(404, { "content-type": "text/plain" });
        res.end("Not found");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address() as net.AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await browser?.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    vi.spyOn(ux.action, "start").mockImplementation(() => undefined as never);
    vi.spyOn(ux.action, "stop").mockImplementation(() => undefined as never);
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "paparazzi-e2e-"));
    output = path.join(tempRoot, "out");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
      tempRoot = undefined;
    }
  });

  it("keeps crawling an alive page after a dead link fails", async (ctx) => {
    if (!browser) {
      ctx.skip("Playwright Chromium is not available");
    }

    const context = await browser.newContext();
    const page = await context.newPage();
    const command = new Paparazzi([], {} as never);
    Object.assign(command, { context });
    vi.spyOn(command, "warn").mockImplementation((input) => input);

    const q = new SetQueue<string>();
    q.push(`${baseUrl}/cascade.html`);

    const result = await command.takeScreenshots(q, page, { ...defaultConfig, output }, ["127.0.0.1"]);

    expect(result.snapped).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.page).not.toBe(page);
    expect(fs.readdirSync(output).filter((file) => file.endsWith(".png"))).toHaveLength(2);

    await context.close();
  });
});
