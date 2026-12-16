const { app, BrowserWindow, Menu, WebContentsView } = require("electron");
const { mkdirSync, readFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { isAbsolute, join } = require("node:path");
const { pathToFileURL } = require("node:url");

const offscreen = process.env.FOREIGN_VIEWS_OFFSCREEN === "1";
const probe = process.env.FV_VERIFY_WEB;
const size = { width: 826, height: 446 };
let surface;

function fail(error) {
  console.error(error);
  app.exit(1);
}

if (offscreen || probe !== undefined) {
  process.on("uncaughtException", fail);
  app.setActivationPolicy("prohibited");
  const profile = join(tmpdir(), "fv-pulse-electron");
  mkdirSync(profile, { recursive: true });
  app.setPath("userData", profile);
} else {
  app.setActivationPolicy("regular");
}
app.enableSandbox();
app.commandLine.appendSwitch("disable-background-networking");

app.whenReady().then(async () => {
  if (offscreen || probe !== undefined) {
    if (!offscreen || !probe || !isAbsolute(probe)) throw Error("Set FOREIGN_VIEWS_OFFSCREEN=1 and an absolute FV_VERIFY_WEB path");
    // A detached renderer exercises the same local files without creating an NSWindow.
    surface = new WebContentsView({ webPreferences: { partition: "offscreen" } });
    surface.setBounds({ x: 0, y: 0, ...size });
  } else {
    // Omit Chromium's hard reload shortcut so Command-Shift-R resets the score.
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }]));
    surface = new BrowserWindow({
      ...size, minWidth: 710, minHeight: 432, titleBarStyle: "hiddenInset", show: false,
    });
  }
  const { webContents } = surface;
  const files = new Set(["index.html", "app.js", "style.css"].map(name => pathToFileURL(join(__dirname, name)).href));
  webContents.session.webRequest.onBeforeRequest(({ url }, respond) => respond({ cancel: !files.has(url) }));
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  await webContents.loadFile(join(__dirname, "index.html"));
  if (!offscreen) return surface.show();

  // Detached macOS views have a 0 × 0 CSS viewport even after setBounds.
  webContents.enableDeviceEmulation({ screenPosition: "desktop", screenSize: size, viewSize: size, scale: 1 });
  const result = await webContents.executeJavaScript(readFileSync(probe, "utf8"));
  if (result !== "pulse-ok") throw Error("Pulse verification failed");
  console.log(result);
  webContents.close();
  app.quit();
}).catch(fail);
