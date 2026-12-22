import { Flags, Interfaces } from "@oclif/core";
import { Flag } from "@oclif/core/interfaces";

export const DEFAULT_WIDTH = 1920;
export const DEFAULT_HEIGHT = 1080;
export const DEFAULT_SCALE = 1;

export const FLAGS: {
    [key: string]: Flag<any>
} = {
    help: Flags.help(),
    version: Flags.version(),
    output: Flags.string({
        char: "o",
        description: "Output location.",
        default: "./images"
    }),
    width: Flags.integer({
        char: "w",
        description: "Width of the output images.",
        default: DEFAULT_WIDTH
    }),
    height: Flags.integer({
        char: "h",
        description: "Height of the output images.",
        default: DEFAULT_HEIGHT
    }),
    scale: Flags.integer({
        char: "s",
        description: "Scale factor for the rendered website.",
        default: DEFAULT_SCALE
    }),
    delay: Flags.integer({
        char: "d",
        description: "Number of ms to wait before taking the screenshot on each page.",
        default: 0
    }),
    "user-agent": Flags.string({
        description: "User Agent to spoof whilst making HTTP requests."
    }),
    device: Flags.string({
        description: "Emulate this device when making HTTP requests."
    }),
    "list-devices": Flags.boolean({
        description: "List all devices which can be emulated and exit (Note this is a long list).",
        default: false
    }),
    "full-page": Flags.boolean({
        description: "Ensure all content on page is included in screenshot (will override width and height settings).",
        default: false
    }),
    "allow-all-hosts": Flags.boolean({
        description: "Take screenshots of any HTTP host, not just those specified.",
        default: false
    }),
    "ignore-anchors": Flags.boolean({
        description: "Don't take screenshots of each separate anchor link.",
        default: false
    }),
}

// Export a type including all "functional" properties
export type PaparazziProps = Omit<
    Interfaces.InferredFlags<typeof FLAGS>,
    "json" | "help" | "version"
>;
