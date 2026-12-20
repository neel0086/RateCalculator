const { app, BrowserWindow, Menu } = require('electron')
const path = require("path");
const isDev = require("electron-is-dev");
const {ipcMain} = require('electron')
// require('@electron/remote/main').initialize()
// require("@electron/remote/main").enable(webContents)
// Menu.setApplicationMenu(false)
let mainWindow;
let autoUpdater;

function getAutoUpdater() {
  if (autoUpdater) return autoUpdater;

  ({ autoUpdater } = require('electron-updater'));
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', () => {
    mainWindow?.webContents.send('update-status', { status: 'available' });
    autoUpdater.downloadUpdate().catch((error) => mainWindow?.webContents.send('update-status', { status: 'error', message: error.message }));
  });
  autoUpdater.on('update-not-available', () => mainWindow?.webContents.send('update-status', { status: 'current' }));
  autoUpdater.on('download-progress', (progress) => mainWindow?.webContents.send('update-status', { status: 'downloading', percent: Math.round(progress.percent) }));
  autoUpdater.on('update-downloaded', () => mainWindow?.webContents.send('update-status', { status: 'downloaded' }));
  autoUpdater.on('error', (error) => mainWindow?.webContents.send('update-status', { status: 'error', message: error.message }));
  return autoUpdater;
}

ipcMain.on('check-for-updates', async () => {
  if (isDev) {
    mainWindow?.webContents.send('update-status', { status: 'dev' });
    return;
  }
  try {
    mainWindow?.webContents.send('update-status', { status: 'checking' });
    await getAutoUpdater().checkForUpdates();
  } catch (error) {
    mainWindow?.webContents.send('update-status', { status: 'error', message: error.message });
  }
});

ipcMain.on('install-update', () => getAutoUpdater().quitAndInstall());
function createWindow() {
  const appIcon = isDev
    ? path.join(__dirname, "company-logo.png")
    : path.join(__dirname, "../build/company-logo.png");

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Rate Calculator",
    icon: appIcon,
    frame: false,
    show: true,
    backgroundColor: '#1f2937',
    // target:'node',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true,
      webSecurity: false
    },
  });
  mainWindow.maximize()
  mainWindow.loadURL(
    isDev
      ? "http://localhost:3000"
      : `file://${path.join(__dirname, "../build/index.html")}`
  );
  // Keep the native window dark while Chromium loads the HTML startup screen.
  mainWindow.on("closed", () => (mainWindow = null));
}

app.on("ready", createWindow);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
app.on("activate", () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// ipcMain.on('synchronous-message', (event, arg) => {
//   console.log(arg) 

//   // Synchronous event emmision
//   event.returnValue = 'sync pong'
// })
