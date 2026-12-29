import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium, type Page } from "playwright";

const execFileAsync = promisify(execFile);
const fixtures = new URL("./fixtures/", import.meta.url);
const cli = new URL("../../bin/run", import.meta.url);
const viewport = { width: 320, height: 240 };
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

async function startFixtureServer() {
  const pages: Record<string, Buffer> = {
    "/": await readFile(new URL("index.html", fixtures)),
    "/second": await readFile(new URL("second.html", fixtures)),
  };
  const server = createServer((request, response) => {
    const page = pages[request.url ?? ""];
    if (!page) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    url: `http://127.0.0.1:${address.port}/`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

async function readScreenshot(page: Page, path: string) {
  const png = await readFile(path);
  assert.deepEqual(png.subarray(0, 8), pngSignature, `${path} must be a PNG`);

  // Sample the background, avoiding platform-dependent font rendering.
  return page.evaluate(async ({ base64, width, height }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create canvas context");
    context.drawImage(image, 0, 0);

    return {
      width: image.width,
      height: image.height,
      background: Array.from(context.getImageData(width - 1, height - 1, 1, 1).data).join(","),
    };
  }, { base64: png.toString("base64"), ...viewport });
}

test("CLI crawls local pages and writes screenshots", { timeout: 60000 }, async (t) => {
  const output = await mkdtemp(join(tmpdir(), "paparazzi-e2e-"));
  t.after(() => rm(output, { recursive: true, force: true }));

  const server = await startFixtureServer();
  t.after(() => server.close());

  const { stdout, stderr } = await execFileAsync(process.execPath, [
    fileURLToPath(cli),
    "--output", output,
    "--width", String(viewport.width),
    "--height", String(viewport.height),
    server.url,
  ], { timeout: 45000 });
  assert.match(stdout, /Finished taking 2 snaps/);
  assert.doesNotMatch(stderr, /failed|could not be snapped/i);

  const files = await readdir(output);
  assert.equal(files.length, 2);
  assert.ok(files.every((file) => file.endsWith(".png")));

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const colors: string[] = [];
  for (const file of files) {
    const screenshot = await readScreenshot(page, join(output, file));
    assert.equal(screenshot.width, viewport.width);
    assert.equal(screenshot.height, viewport.height);
    colors.push(screenshot.background);
  }
  assert.deepEqual(colors.sort(), ["180,90,40,255", "30,80,130,255"].sort());
});
