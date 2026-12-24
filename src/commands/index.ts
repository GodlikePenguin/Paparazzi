import { Browser, BrowserContextOptions, chromium, devices, Page, ViewportSize } from "playwright";
import fs from "fs";
import { addLinks, canonicalizeUrl, normalizeUrl, screenshot, SetQueue, stripPrefix } from "../lib/index.js";
import { ux, Command } from "@oclif/core"
import { DEFAULT_HEIGHT, DEFAULT_SCALE, DEFAULT_WIDTH, FLAGS, PaparazziProps } from "../lib/PaparazziProps.js";

// Defining the type locally as it is not exported from Playwright
type DeviceDescriptor = {
    viewport: ViewportSize;
    userAgent: string;
    deviceScaleFactor: number;
    isMobile: boolean;
    hasTouch: boolean;
    defaultBrowserType: "chromium" | "firefox" | "webkit";
};

export class Paparazzi extends Command {
    static enableVersionFlag = true;
    static description = "A tool to take snaps of all angles of your website";
    static usage = "[flags] <URL1> [<URL2> ...]";
    static flags = FLAGS;

    static strict = false;

    private browser: Browser | undefined;

    async run(): Promise<void> {
        const { flags, argv } = await this.parse(Paparazzi);
        if (flags["list-devices"]) {
            this.log("Available devices are:");
            Object.entries(devices).forEach(([key, value]) => this.log(`${key}: ${JSON.stringify(value, null, 2)}`));
            this.exit();
        }

        if (argv.length === 0) {
            this.error("You must specify at least one URL", { exit: 1 });
        }

        const realDevice = await this.setupDevice(flags);

        const q = new SetQueue<string>();

        const allowedHosts: string[] = [];
        for (const arg of argv) {
            let url: string;
            try {
                url = canonicalizeUrl(normalizeUrl(arg as string));
            } catch (error) {
                this.error(`Invalid URL "${arg}": ${error instanceof Error ? error.message : String(error)}`, { exit: 1 });
            }
            //ignore www. so we're more versatile
            //needs .trim to remove white space too
            allowedHosts.push(stripPrefix(new URL(url).hostname, "www.").trim());
            q.push(url);
        }

        fs.mkdirSync(flags.output, { recursive: true });

        if (!flags["allow-all-hosts"]) console.log(`Only snapping pages from: ${allowedHosts}`);

        const page = await this.setupPage(realDevice, flags);

        await this.takeScreenshots(q, page, flags, allowedHosts);

        this.log(`Finished taking ${q.size()} snaps`);

        await page.close();
        await this.browser?.close();
    }

    async setupDevice(flags: PaparazziProps): Promise<DeviceDescriptor | undefined> {
        let realDevice: DeviceDescriptor | undefined = undefined;
        if (flags.device) {
            realDevice = devices[flags.device];
            if (realDevice === undefined) {
                this.error(`Unrecognised device: ${flags.device}`, { exit: 1 });
            }
        }
        return realDevice;
    }

    async setupPage(realDevice: DeviceDescriptor | undefined, flags: PaparazziProps): Promise<Page> {
        this.browser = await chromium.launch();
        const contextOptions: BrowserContextOptions = realDevice !== undefined
            ? {
                viewport: (flags.width !== DEFAULT_WIDTH || flags.height !== DEFAULT_HEIGHT)
                    ? { width: flags.width, height: flags.height }
                    : realDevice.viewport,
                userAgent: flags["user-agent"] ?? realDevice.userAgent,
                deviceScaleFactor: flags.scale !== DEFAULT_SCALE ? flags.scale : realDevice.deviceScaleFactor,
                isMobile: realDevice.isMobile,
                hasTouch: realDevice.hasTouch,
            }
            : {
                viewport: {
                    height: flags.height,
                    width: flags.width
                },
                userAgent: flags["user-agent"],
                deviceScaleFactor: flags.scale
            };
        const context = await this.browser.newContext(contextOptions);
        return await context.newPage();
    }

    async takeScreenshots(q: SetQueue<string>, page: Page, flags: PaparazziProps, allowedHosts: string[]) {
        let failed = 0;
        while (!q.empty()) {
            const url = q.pop();
            let success = false;
            ux.action.start(`Snapping ${url}`);
            try {
                await screenshot({
                    page: page,
                    url: url,
                    baseProps: flags
                });
                await addLinks({
                    page: page,
                    queue: q,
                    allowedHosts: allowedHosts,
                    baseProps: flags
                });
                success = true;
            } catch (error) {
                failed++;
                this.warn(`Failed to snap ${url}: ${error instanceof Error ? error.message : String(error)}`);
            } finally {
                ux.action.stop(success ? undefined : "failed");
            }
        }
        if (failed > 0) {
            this.warn(`${failed} page(s) could not be snapped`);
        }
    }

    async finally(): Promise<void> {
        await this.browser?.close();
    }
}
