import { Page } from "playwright";
import { PaparazziProps } from "./PaparazziProps.js";
import SetQueue from "./SetQueue.js";

export function stripPrefix(base: string, prefix: string): string {
  if (base.startsWith(prefix)) {
    return base.substring(prefix.length);
  }
  return base;
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1" || host.endsWith(".local");
}

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("URL cannot be empty");
  }
  const hasProtocol = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed);
  const candidate = hasProtocol ? trimmed : `https://${trimmed}`;
  const url = new URL(candidate);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported protocol "${url.protocol}"`);
  }
  if (!hasProtocol && isLocalHostname(url.hostname)) {
    url.protocol = "http:";
  }
  return url.toString();
}

export type ScreenshotProps = {
  page: Page,
  url: string,
  baseProps: PaparazziProps
}

export async function screenshot(props: ScreenshotProps) {
  const fileName = props.url.replace(/\//g, "_");
  const response = await props.page.goto(props.url);
  if (response && response.status() >= 400) {
    throw new Error(`HTTP ${response.status()}`);
  }
  await props.page.waitForTimeout(props.baseProps.delay);
  await props.page.screenshot({
    path: `${props.baseProps.output}/${fileName}.png`,
    type: "png",
    fullPage: props.baseProps["full-page"]
  });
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
      // Only crawl web pages. mailto:, tel:, javascript:, etc. are not navigable.
      if (ul.protocol !== "http:" && ul.protocol !== "https:") {
        continue;
      }
      if (!props.baseProps["allow-all-hosts"] && !props.allowedHosts.includes(stripPrefix(ul.hostname, "www.").trim())) {
        continue;
      }
      if (props.baseProps["ignore-anchors"]) {
        // Strip everything from the first "#", including bare trailing "#"
        // and fragments that themselves contain "#".
        const withoutAnchor = l.split("#")[0];
        props.queue.push(withoutAnchor || l);
      } else {
        props.queue.push(l);
      }
    } catch {
      console.log(`Could not parse ${l}, skipping.`)
    }
  }
}
