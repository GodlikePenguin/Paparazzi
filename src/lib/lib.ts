import { Page } from "playwright";
import { PaparazziProps } from "./PaparazziProps.js";
import SetQueue from "./SetQueue.js";

export function stripPrefix(base: string, prefix: string): string {
  if (base.startsWith(prefix)) {
    return base.substring(prefix.length);
  }
  return base;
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
  return url.toString();
}

/**
 * Normalize a URL so equivalent links compare equal in the crawl queue.
 * Collapses duplicate and trailing slashes in the path while preserving
 * query strings and anchors. The URL constructor already lower-cases the
 * host and removes default ports.
 */
export function canonicalizeUrl(input: string): string {
  const url = new URL(input);
  const path = url.pathname.replace(/\/{2,}/g, "/");
  url.pathname = path.length > 1 ? path.replace(/\/+$/, "") : "/";
  return url.toString();
}

export type ScreenshotProps = {
  page: Page,
  url: string,
  baseProps: PaparazziProps
}

export async function screenshot(props: ScreenshotProps) {
  const fileName = props.url.replace(/\//g, "_");
  await props.page.goto(props.url);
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
        props.queue.push(canonicalizeUrl(withoutAnchor || l));
      } else {
        props.queue.push(canonicalizeUrl(l));
      }
    } catch {
      console.log(`Could not parse ${l}, skipping.`)
    }
  }
}
