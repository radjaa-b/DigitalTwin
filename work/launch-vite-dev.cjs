const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const path = require("path");

const project = path.resolve(__dirname, "..");
const node = process.execPath;
const vite = path.join(project, "node_modules", "vite", "bin", "vite.js");
const staticServer = path.join(__dirname, "static-server.cjs");
const out = fs.openSync(path.join(__dirname, "vite-dev.out.log"), "a");
const err = fs.openSync(path.join(__dirname, "vite-dev.err.log"), "a");
const host = "127.0.0.1";
const port = 5173;
const url = `http://${host}:${port}/`;
const defaultStations = ["supervision", "operator", "plc"];
const stationsToOpen = (process.env.OPEN_STATIONS || defaultStations.join(","))
  .split(",")
  .map((station) => station.trim())
  .filter(Boolean);
const stationUrls = stationsToOpen.map((station) => `${url}?station=${encodeURIComponent(station)}`);
const shouldOpenBrowser = process.env.NO_OPEN !== "1";

function isReachable(target) {
  return new Promise((resolve) => {
    const req = http.get(target, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function openBrowser() {
  if (!shouldOpenBrowser) return;
  for (const stationUrl of stationUrls) {
    const child = spawn("cmd", ["/c", "start", "", stationUrl], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  }
}

async function waitUntilReady() {
  for (let i = 0; i < 30; i += 1) {
    if (await isReachable(url)) return true;
    await wait(500);
  }
  return false;
}

async function main() {
  if (await isReachable(url)) {
    console.log(`Digital twin is already running at ${url}`);
    openBrowser();
    return;
  }

  const hasVite = fs.existsSync(vite);
  const args = hasVite ? [vite, "--host", host, "--port", String(port), "--strictPort"] : [staticServer];
  const cwd = hasVite ? project : __dirname;

  const child = spawn(node, args, {
    cwd,
    detached: true,
    stdio: ["ignore", out, err],
    windowsHide: true,
  });
  child.unref();

  if (await waitUntilReady()) {
    console.log(`Digital twin ready at ${url}`);
    openBrowser();
  } else {
    console.error(`Digital twin did not become ready at ${url}. Check work/vite-dev.err.log.`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
