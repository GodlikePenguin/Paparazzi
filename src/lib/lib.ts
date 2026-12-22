import { createHash } from "crypto";
import { Page } from "playwright";
import { PaparazziProps } from "./PaparazziProps.js";
import SetQueue from "./SetQueue.js";

export function stripPrefix(base: string, prefix: string): string {
  if (base.startsWith(prefix)) {
    return base.substring(prefix.length);
  }
  return base;
}

export type ScreenshotProps = {
  page: Page,
  url: string,
  baseProps: PaparazziProps
}

export async function screenshot(props: ScreenshotProps) {
  const fileName = urlToFileName(props.url);
  await props.page.goto(props.url);
  await props.page.waitForTimeout(props.baseProps.delay);
  await props.page.screenshot({
    path: `${props.baseProps.output}/${fileName}.png`,
    type: "png",
    fullPage: props.baseProps["full-page"]
  });
}

/**
 * Build a safe, unique file name for a URL. Different URLs can map to the
 * same characters once `/` is replaced (e.g. /a/b vs /a_b) and raw URLs can
 * contain characters that are invalid in file names, so append a short hash
 * of the original URL.
 */
export function urlToFileName(url: string): string {
  const slug = url
    .replace(/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//, "")
    .replace(/[^a-zA-Z0-9.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100) || "page";
  const hash = createHash("sha256").update(url).digest("hex").slice(0, 8);
  return `${slug}-${hash}`;
}

export type AddLinksProps = {
  page: Page,
  queue: SetQueue<string>,
  allowedHosts: Array<string>,
  baseProps: PaparazziProps
}

export async function addLinks(props: AddLinksProps) {
  //Get all the links on the page, ignore empty href.
  const links = await props.page.$$eval("a", elements => { return elements.map(a => a.href).filter(a => a) });

  for (const l of links) {
    try {
      const ul = new URL(l);
      if (!props.baseProps["allow-all-hosts"] && !props.allowedHosts.includes(stripPrefix(ul.hostname, "www.").trim())) {
        continue;
      }
      if (props.baseProps["ignore-anchors"]) {
        props.queue.push(l.substring(0, l.lastIndexOf("#")) || l);
      } else {
        props.queue.push(l);
      }
    } catch (e) {
      console.log(`Could not parse ${l}, skipping.`)
    }
  }
}
