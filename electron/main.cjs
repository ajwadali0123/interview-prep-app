const {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  net,
  protocol,
  session,
  shell,
  systemPreferences,
} = require('electron');
const { spawn } = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'iprep-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

const GITHUB_OWNER = 'ajwadali0123';
const GITHUB_REPO = 'interview-prep-app';

function compareSemver(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'InterviewPrep-Studio',
          Accept: 'application/vnd.github+json',
        },
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          resolve(fetchJson(res.headers.location));
          return;
        }
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`GitHub API error (${res.statusCode})`));
            return;
          }
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(err);
          }
        });
      },
    );
    req.on('error', reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'InterviewPrep-Studio',
        },
      },
      async (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          try {
            await downloadFile(res.headers.location, destPath);
            resolve();
          } catch (err) {
            reject(err);
          }
          return;
        }
        if (res.statusCode && res.statusCode >= 400) {
          res.resume();
          reject(new Error(`Download failed (${res.statusCode})`));
          return;
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', async () => {
          try {
            await fs.writeFile(destPath, Buffer.concat(chunks));
            resolve();
          } catch (err) {
            reject(err);
          }
        });
      },
    );
    req.on('error', reject);
  });
}

function pickPlatformAsset(assets) {
  if (!Array.isArray(assets)) return null;
  if (process.platform === 'win32') {
    const exeAssets = assets.filter(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.exe'),
    );
    if (exeAssets.length === 0) return null;
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
    if (isPortable) {
      return exeAssets.find((a) => !a.name.toLowerCase().includes('setup')) || exeAssets[0];
    }
    return exeAssets.find((a) => a.name.toLowerCase().includes('setup')) || exeAssets[0];
  }
  if (process.platform === 'linux') {
    return (
      assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.appimage')) ||
      null
    );
  }
  if (process.platform === 'darwin') {
    const archTag = process.arch === 'arm64' ? 'arm64' : 'x64';
    const zips = assets.filter(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.zip'),
    );
    return (
      zips.find((a) => a.name.toLowerCase().includes(archTag)) ||
      zips[0] ||
      assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.dmg')) ||
      null
    );
  }
  return null;
}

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

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const existingWin = BrowserWindow.getAllWindows()[0];
    if (existingWin) {
      if (existingWin.isMinimized()) {
        existingWin.restore();
      }
      existingWin.focus();
    }
  });

  app.whenReady().then(async () => {
  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    try {
      await systemPreferences.askForMediaAccess('microphone');
      await systemPreferences.askForMediaAccess('camera');
    } catch {
      // Ignore if denied or unavailable
    }
  }

  // Allow microphone, camera, and system audio capture in Electron on Linux, Windows, and macOS
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (
      permission === 'media' ||
      permission === 'mediaKeySystem' ||
      permission === 'display-capture'
    ) {
      callback(true);
      return;
    }
    callback(false);
  });

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'media' || permission === 'display-capture';
  });

  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => {
        if (sources.length === 0) {
          callback({});
          return;
        }
        callback({ video: sources[0], audio: 'loopback' });
      })
      .catch(() => {
        callback({});
      });
  });

  const allowedMediaDirs = new Set();

  protocol.handle('iprep-media', async (request) => {
    try {
      const url = new URL(request.url);
      const dirParam = url.searchParams.get('dir');
      const fileParam = url.searchParams.get('file');
      if (!dirParam || !fileParam) {
        return new Response('Missing media parameters', { status: 400 });
      }
      const resolvedDir = path.resolve(dirParam);
      if (!allowedMediaDirs.has(resolvedDir)) {
        return new Response('Forbidden', { status: 403 });
      }
      const safeFile = path.basename(fileParam);
      if (!safeFile || safeFile === '.' || safeFile === '..') {
        return new Response('Invalid media file', { status: 400 });
      }
      const targetPath = path.join(resolvedDir, 'media', safeFile);
      return net.fetch(pathToFileURL(targetPath).href, { headers: request.headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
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
    allowedMediaDirs.add(path.resolve(result.filePaths[0]));
    return result.filePaths[0];
  });

  const readExistingMediaFiles = async (dirPath) => {
    try {
      const entries = await fs.readdir(path.join(dirPath, 'media'));
      return new Set(entries);
    } catch {
      return new Set();
    }
  };

  const readLibraryIndexFromDir = async (dirPath, { filterMissingMedia = false } = {}) => {
    allowedMediaDirs.add(path.resolve(dirPath));
    const indexPath = path.join(dirPath, 'library.json');
    try {
      const raw = await fs.readFile(indexPath, 'utf-8');
      const parsed = JSON.parse(raw);
      const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
      const responses = Array.isArray(parsed.responses) ? parsed.responses : [];
      const mockInterviews = Array.isArray(parsed.mockInterviews) ? parsed.mockInterviews : [];

      if (!filterMissingMedia) {
        return { questions, responses, mockInterviews };
      }

      const existingFiles = await readExistingMediaFiles(dirPath);
      return {
        questions: questions.filter((q) => q?.fileName && existingFiles.has(path.basename(q.fileName))),
        responses: responses.filter((r) => r?.fileName && existingFiles.has(path.basename(r.fileName))),
        mockInterviews: mockInterviews.filter(
          (m) => m?.fileName && existingFiles.has(path.basename(m.fileName)),
        ),
      };
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        throw err;
      }
      return { questions: [], responses: [], mockInterviews: [] };
    }
  };

  const readMediaFromDir = async (dirPath, fileName) => {
    allowedMediaDirs.add(path.resolve(dirPath));
    const mediaDir = path.join(dirPath, 'media');
    const safeName = path.basename(fileName);
    const buf = await fs.readFile(path.join(mediaDir, safeName));
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  };

  const readLibraryFromDir = async (dirPath) => {
    const index = await readLibraryIndexFromDir(dirPath);
    const readMedia = (fileName) => readMediaFromDir(dirPath, fileName);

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

    const mockInterviews = [];
    for (const m of index.mockInterviews || []) {
      try {
        const bytes = await readMedia(m.fileName);
        mockInterviews.push({ ...m, bytes });
      } catch {
        // Skip entries whose media file was manually removed
      }
    }

    return { questions, responses, mockInterviews };
  };

  ipcMain.handle('fs:loadLibrary', async (_event, dirPath) => {
    return readLibraryFromDir(dirPath);
  });

  ipcMain.handle('fs:loadLibraryIndex', async (_event, dirPath) => {
    return readLibraryIndexFromDir(dirPath, { filterMissingMedia: true });
  });

  ipcMain.handle('fs:readMediaFile', async (_event, dirPath, fileName) => {
    return readMediaFromDir(dirPath, fileName);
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
    allowedMediaDirs.add(path.resolve(dirPath));
    await fs.mkdir(dirPath, { recursive: true });
    const indexPath = path.join(dirPath, 'library.json');
    const tmpPath = `${indexPath}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(indexData, null, 2), 'utf-8');
    await fs.rename(tmpPath, indexPath);
  });

  ipcMain.handle('fs:saveMediaFile', async (_event, dirPath, fileName, bytes) => {
    allowedMediaDirs.add(path.resolve(dirPath));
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

  ipcMain.handle('fs:exportDirectory', async (_event, sourceDir, destDir) => {
    const resolvedSource = path.resolve(sourceDir);
    const resolvedDest = path.resolve(destDir);
    if (resolvedSource === resolvedDest) {
      throw new Error('Destination folder must be different from the active recordings folder.');
    }

    await fs.mkdir(resolvedDest, { recursive: true });
    const index = await readLibraryIndexFromDir(resolvedSource);
    await fs.writeFile(path.join(resolvedDest, 'library.json'), JSON.stringify(index, null, 2), 'utf-8');

    const srcMediaDir = path.join(resolvedSource, 'media');
    const destMediaDir = path.join(resolvedDest, 'media');
    let filesCopied = 0;
    try {
      const entries = await fs.readdir(srcMediaDir);
      await fs.mkdir(destMediaDir, { recursive: true });
      for (const entry of entries) {
        const safeName = path.basename(entry);
        await fs.copyFile(path.join(srcMediaDir, safeName), path.join(destMediaDir, safeName));
        filesCopied += 1;
      }
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        throw err;
      }
    }

    return { filesCopied };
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
      let uninstallExeCmd = '';
      if (app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE) {
        const nsisUninstaller = path.join(
          path.dirname(app.getPath('exe')),
          'Uninstall InterviewPrep Studio.exe',
        );
        try {
          await fs.access(nsisUninstaller);
          uninstallExeCmd = `start "" "${nsisUninstaller.replace(/"/g, '""')}" /S & `;
        } catch {
          if (executableTarget) {
            uninstallExeCmd = `del /f /q "${executableTarget.replace(/"/g, '""')}" & `;
          }
        }
      } else if (executableTarget) {
        uninstallExeCmd = `del /f /q "${executableTarget.replace(/"/g, '""')}" & `;
      }
      const cmd = `timeout /t 2 /nobreak >nul & ${uninstallExeCmd}rmdir /s /q "${escapedUserData}"`;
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

  ipcMain.handle('app:checkUpdate', async () => {
    const currentVersion = app.getVersion();
    const release = await fetchJson(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
    );
    const latestTag = String(release.tag_name || '');
    const latestVersion = latestTag.replace(/^v/i, '');
    const asset = pickPlatformAsset(release.assets);
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;

    return {
      updateAvailable,
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      releaseUrl: release.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
      assetName: asset?.name || null,
      assetUrl: asset?.browser_download_url || null,
    };
  });

  ipcMain.handle('app:installUpdate', async (_event, assetUrl, assetName, releaseUrl) => {
    if (!app.isPackaged || !assetUrl || !assetName) {
      if (releaseUrl) {
        await shell.openExternal(releaseUrl);
      }
      return {
        started: false,
        reason: app.isPackaged
          ? 'No compatible installer asset found; opened releases page.'
          : 'Auto-replace is only available in packaged executables; opened releases page.',
      };
    }

    const tempPath = path.join(os.tmpdir(), `interviewprep-update-${Date.now()}-${path.basename(assetName)}`);
    await downloadFile(assetUrl, tempPath);

    if (process.platform === 'win32') {
      if (process.env.PORTABLE_EXECUTABLE_FILE) {
        const currentExe = process.env.PORTABLE_EXECUTABLE_FILE;
        const cmd = `timeout /t 2 /nobreak >nul & move /y "${tempPath.replace(/"/g, '""')}" "${currentExe.replace(/"/g, '""')}" & start "" "${currentExe.replace(/"/g, '""')}"`;
        const child = spawn('cmd.exe', ['/c', cmd], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.unref();
        setTimeout(() => app.exit(0), 150);
        return { started: true };
      }

      const cmd = `timeout /t 1 /nobreak >nul & start "" "${tempPath.replace(/"/g, '""')}"`;
      const child = spawn('cmd.exe', ['/c', cmd], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      setTimeout(() => app.exit(0), 150);
      return { started: true };
    }

    if (process.platform === 'linux' && process.env.APPIMAGE) {
      const currentAppImage = process.env.APPIMAGE;
      const qTemp = tempPath.replace(/'/g, `'\\''`);
      const qDest = currentAppImage.replace(/'/g, `'\\''`);
      const child = spawn(
        'sh',
        ['-c', `sleep 1 && mv -f '${qTemp}' '${qDest}' && chmod +x '${qDest}' && '${qDest}' &`],
        { detached: true, stdio: 'ignore' },
      );
      child.unref();
      setTimeout(() => app.exit(0), 150);
      return { started: true };
    }

    if (process.platform === 'darwin' && assetName.toLowerCase().endsWith('.zip')) {
      const exePath = app.getPath('exe');
      const bundlePath = path.resolve(exePath, '..', '..', '..');
      if (bundlePath.endsWith('.app')) {
        const unpackDir = path.join(os.tmpdir(), `interviewprep-unpack-${Date.now()}`);
        const qTemp = tempPath.replace(/'/g, `'\\''`);
        const qUnpack = unpackDir.replace(/'/g, `'\\''`);
        const qBundle = bundlePath.replace(/'/g, `'\\''`);
        const script = `sleep 1 && mkdir -p '${qUnpack}' && ditto -xk '${qTemp}' '${qUnpack}' && rm -rf '${qBundle}' && mv '${qUnpack}'/*.app '${qBundle}' && rm -rf '${qTemp}' '${qUnpack}' && open -a '${qBundle}'`;
        const child = spawn('sh', ['-c', script], { detached: true, stdio: 'ignore' });
        child.unref();
        setTimeout(() => app.exit(0), 150);
        return { started: true };
      }
    }

    await shell.openPath(tempPath);
    return { started: true };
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
}
