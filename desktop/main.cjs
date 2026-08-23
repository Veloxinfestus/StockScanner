const { app, BrowserWindow, shell, dialog } = require("electron");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const fs = require("fs");

const PORT = Number(process.env.STOCK_SCANNER_PORT || 3921);
const HOST = "127.0.0.1";

/** @type {import('child_process').ChildProcess | null} */
let serverProcess = null;
/** @type {BrowserWindow | null} */
let mainWindow = null;

function userDataDir() {
  return path.join(app.getPath("userData"), "data");
}

function logFile() {
  return path.join(app.getPath("userData"), "desktop.log");
}

function log(line) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.appendFileSync(logFile(), `[${new Date().toISOString()}] ${line}\n`);
  } catch {
    // ignore
  }
}

function waitForServer(url, attempts = 120) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const tick = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(undefined);
      });
      req.on("error", () => {
        n += 1;
        if (n >= attempts) reject(new Error("Local scanner server failed to start"));
        else setTimeout(tick, 250);
      });
    };
    tick();
  });
}

function resolveNodeBinary() {
  const bundled = path.join(process.resourcesPath, "node.exe");
  if (fs.existsSync(bundled)) return bundled;
  return "node";
}

function startPackagedServer() {
  const standaloneDir = path.join(process.resourcesPath, "standalone");
  const serverJs = path.join(standaloneDir, "server.js");
  const nodeModules = path.join(standaloneDir, "node_modules");

  log(`standaloneDir=${standaloneDir}`);
  log(`serverJs exists=${fs.existsSync(serverJs)}`);
  log(`node_modules exists=${fs.existsSync(nodeModules)}`);

  if (!fs.existsSync(serverJs)) {
    throw new Error(`Missing packaged server at ${serverJs}`);
  }
  if (!fs.existsSync(nodeModules)) {
    throw new Error(
      `Missing standalone node_modules at ${nodeModules}. Rebuild with npm run desktop:build.`
    );
  }

  fs.mkdirSync(userDataDir(), { recursive: true });

  const outLog = path.join(app.getPath("userData"), "server.log");
  const out = fs.openSync(outLog, "a");
  const nodeBinary = resolveNodeBinary();
  log(`nodeBinary=${nodeBinary}`);

  // Prefer real node.exe. Avoid ELECTRON_RUN_AS_NODE on the Electron binary —
  // it can destabilize the parent process on Windows.
  const useElectronAsNode = nodeBinary === process.execPath;
  serverProcess = spawn(nodeBinary, [serverJs], {
    cwd: standaloneDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: useElectronAsNode ? "1" : "",
      PORT: String(PORT),
      HOSTNAME: HOST,
      STOCK_SCANNER_DATA_DIR: userDataDir(),
    },
    stdio: ["ignore", out, out],
    windowsHide: true,
    detached: false,
  });

  serverProcess.on("exit", (code, signal) => {
    log(`server exited code=${code} signal=${signal}`);
    serverProcess = null;
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 880,
    minHeight: 560,
    backgroundColor: "#0b1220",
    title: "Stock Scanner",
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.on("did-fail-load", (_e, code, desc, url) => {
    log(`did-fail-load code=${code} desc=${desc} url=${url}`);
    dialog.showErrorBox(
      "Stock Scanner page failed to load",
      `${desc} (${code})\n${url}\n\nLog: ${logFile()}`
    );
  });

  mainWindow.webContents.on("did-finish-load", () => {
    log("did-finish-load");
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on("render-process-gone", (_e, details) => {
    log(`render-process-gone reason=${details.reason}`);
  });

  mainWindow.on("closed", () => {
    log("window closed");
    mainWindow = null;
  });

  mainWindow.loadURL(`http://${HOST}:${PORT}`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

async function boot() {
  log(`boot packaged=${app.isPackaged}`);
  if (app.isPackaged) {
    startPackagedServer();
  }

  await waitForServer(`http://${HOST}:${PORT}`);
  log("server ready");
  createWindow();
}

app.disableHardwareAcceleration();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    boot().catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      log(`boot failed: ${message}`);
      dialog.showErrorBox(
        "Stock Scanner failed to start",
        `${message}\n\nLog: ${logFile()}`
      );
      app.quit();
    });
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}

app.on("window-all-closed", () => {
  log("window-all-closed");
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  log("before-quit");
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
    serverProcess = null;
  }
});

process.on("uncaughtException", (err) => {
  log(`uncaughtException: ${err?.stack || err}`);
});
