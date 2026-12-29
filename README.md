<p align="center">
    <img width=256 src="https://raw.githubusercontent.com/GodlikePenguin/Paparazzi/master/assets/logo.png">
    <br />
    <a href="https://www.npmjs.com/package/paparazzi-cli"><img alt="npm" src="https://img.shields.io/npm/v/paparazzi-cli?logo=npm"></a>
</p>

Small tool to take screenshots of all reachable pages on a website.

Takes a screenshot of the requested page and then scrapes the page for `a` elements and repeats.

## Installation:
```
npm i -g paparazzi-cli
```

## Usage:
```
A tool to take snaps of all angles of your website

USAGE
  $ paparazzi-cli  [flags] <URL1> [<URL2> ...]

FLAGS
  -d, --delay=<value>       Number of ms to wait before taking the screenshot on
                            each page.
  -h, --height=<value>      [default: 1080] Height of the output images.
  -o, --output=<value>      [default: ./images] Output location.
  -s, --scale=<value>       [default: 1] Scale factor for the rendered website.
  -w, --width=<value>       [default: 1920] Width of the output images.
      --allow-all-hosts     Take screenshots of any HTTP host, not just those
                            specified.
      --device=<value>      Emulate this device when making HTTP requests.
      --full-page           Ensure all content on page is included in screenshot
                            (will override width and height settings).
      --help                Show CLI help.
      --ignore-anchors      Don't take screenshots of each separate anchor link.
      --list-devices        List all devices which can be emulated and exit
                            (Note this is a long list).
      --user-agent=<value>  User Agent to spoof whilst making HTTP requests.
      --version             Show CLI version.

DESCRIPTION
  A tool to take snaps of all angles of your website
```

The full set of options can be found using `paparazzi-cli --help`

## Exit codes
- `0` — all requested pages were snapped successfully.
- `1` — one or more pages could not be snapped (or the input was invalid).

## End-to-end test

The CLI end-to-end test serves local fixture pages and checks the screenshots
produced by a real Chromium browser. Install the project dependencies and
Chromium, then run:

```bash
npm ci
npx playwright install chromium
npm run test:e2e
```

On Linux, Chromium may also require system packages; use
`npx playwright install --with-deps chromium` to install them.
