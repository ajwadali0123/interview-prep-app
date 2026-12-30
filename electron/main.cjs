const { app, BrowserWindow, dialog, ipcMain, session, systemPreferences } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const path = require('path');

function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start >= timeoutMs) {
          reject(new Error(`Timed out waiting for dev server at ${url}`));
          return;
        }
        setTimeout(attempt, 250);
      });
      req.setTimeout(1000, () => {
        req.destroy();
      });
    };
    attempt();
  });
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#09090b',
    title: 'InterviewPrep Studio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl =
    process.env.VITE_DEV_SERVER_URL ||
    (process.argv.includes('--dev') ? 'http://127.0.0.1:5173' : '');

  if (devUrl) {
    try {
      await waitForServer(devUrl);
    } catch {
      // Fall through to loadURL which will surface any error if server failed to start
    }
    await win.loadURL(devUrl);
  } else {
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(async () => {
  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    try {
      await systemPreferences.askForMediaAccess('microphone');
      await systemPreferences.askForMediaAccess('camera');
    } catch {
      // Ignore if denied or unavailable
    }
  }

  // Allow microphone and camera access in Electron on Linux, Windows, and macOS
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'mediaKeySystem') {
      callback(true);
      return;
    }
    callback(false);
  });

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'media';
  });

  // Local directory storage IPC handlers
  ipcMain.handle('fs:pickDirectory', async () => {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    const result = await dialog.showOpenDialog(win, {
      title: 'Choose Recordings Directory',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  const readLibraryFromDir = async (dirPath) => {
    const indexPath = path.join(dirPath, 'library.json');
    let index = { questions: [], responses: [] };
    try {
      const raw = await fs.readFile(indexPath, 'utf-8');
      const parsed = JSON.parse(raw);
      index = {
        questions: Array.isArray(parsed.questions) ? parsed.questions : [],
        responses: Array.isArray(parsed.responses) ? parsed.responses : [],
      };
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        throw err;
      }
    }

    const mediaDir = path.join(dirPath, 'media');
    const readMedia = async (fileName) => {
      const safeName = path.basename(fileName);
      const buf = await fs.readFile(path.join(mediaDir, safeName));
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    };

    const questions = [];
    for (const q of index.questions) {
      try {
        const bytes = await readMedia(q.fileName);
        questions.push({ ...q, bytes });
      } catch {
        // Skip entries whose media file was manually removed
      }
    }

    const responses = [];
    for (const r of index.responses) {
      try {
        const bytes = await readMedia(r.fileName);
        responses.push({ ...r, bytes });
      } catch {
        // Skip entries whose media file was manually removed
      }
    }

    return { questions, responses };
  };

  ipcMain.handle('fs:loadLibrary', async (_event, dirPath) => {
    return readLibraryFromDir(dirPath);
  });

  ipcMain.handle('fs:loadDefaultLibrary', async () => {
    const distDir = path.join(__dirname, '..', 'dist', 'default-recordings');
    const publicDir = path.join(__dirname, '..', 'public', 'default-recordings');
    try {
      await fs.access(path.join(distDir, 'library.json'));
      return readLibraryFromDir(distDir);
    } catch {
      return readLibraryFromDir(publicDir);
    }
  });

  ipcMain.handle('fs:saveLibraryIndex', async (_event, dirPath, indexData) => {
    await fs.mkdir(dirPath, { recursive: true });
    const indexPath = path.join(dirPath, 'library.json');
    await fs.writeFile(indexPath, JSON.stringify(indexData, null, 2), 'utf-8');
  });

  ipcMain.handle('fs:saveMediaFile', async (_event, dirPath, fileName, bytes) => {
    const mediaDir = path.join(dirPath, 'media');
    await fs.mkdir(mediaDir, { recursive: true });
    const safeName = path.basename(fileName);
    await fs.writeFile(path.join(mediaDir, safeName), Buffer.from(bytes));
  });

  ipcMain.handle('fs:deleteMediaFiles', async (_event, dirPath, fileNames) => {
    const mediaDir = path.join(dirPath, 'media');
    for (const fileName of fileNames) {
      const safeName = path.basename(fileName);
      try {
        await fs.unlink(path.join(mediaDir, safeName));
      } catch (err) {
        if (!err || err.code !== 'ENOENT') {
          throw err;
        }
      }
    }
  });

  ipcMain.handle('app:uninstall', async () => {
    const userDataDir = app.getPath('userData');
    let executableTarget = null;

    if (app.isPackaged) {
      if (process.platform === 'win32') {
        executableTarget = process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe');
      } else if (process.platform === 'linux') {
        executableTarget = process.env.APPIMAGE || null;
      } else if (process.platform === 'darwin') {
        const exePath = app.getPath('exe');
        const bundlePath = path.resolve(exePath, '..', '..', '..');
        if (bundlePath.endsWith('.app')) {
          executableTarget = bundlePath;
        }
      }
    }

    // Clear Chromium session storage before exiting
    try {
      await session.defaultSession.clearStorageData();
    } catch {
      // Ignore if session cleanup partially fails; folder removal below handles the rest
    }

    if (process.platform === 'win32') {
      const escapedUserData = userDataDir.replace(/"/g, '""');
      const deleteExeCmd = executableTarget
        ? `del /f /q "${executableTarget.replace(/"/g, '""')}" & `
        : '';
      const cmd = `timeout /t 2 /nobreak >nul & ${deleteExeCmd}rmdir /s /q "${escapedUserData}"`;
      const child = spawn('cmd.exe', ['/c', cmd], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
    } else {
      const targets = [userDataDir, ...(executableTarget ? [executableTarget] : [])];
      const quoted = targets.map((t) => `'${t.replace(/'/g, `'\\''`)}'`).join(' ');
      const child = spawn('sh', ['-c', `sleep 1 && rm -rf ${quoted}`], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    }

    setTimeout(() => {
      app.exit(0);
    }, 150);

    return { scheduled: true, isPackaged: app.isPackaged };
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
