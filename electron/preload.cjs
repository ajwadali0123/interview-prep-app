const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronEnv', {
  platform: process.platform,
  uninstallApp: () => ipcRenderer.invoke('app:uninstall'),
  checkForUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  installUpdate: (assetUrl, assetName, releaseUrl) =>
    ipcRenderer.invoke('app:installUpdate', assetUrl, assetName, releaseUrl),
});

contextBridge.exposeInMainWorld('electronFS', {
  pickDirectory: () => ipcRenderer.invoke('fs:pickDirectory'),
  loadLibrary: (dirPath) => ipcRenderer.invoke('fs:loadLibrary', dirPath),
  loadLibraryIndex: (dirPath) => ipcRenderer.invoke('fs:loadLibraryIndex', dirPath),
  readMediaFile: (dirPath, fileName) => ipcRenderer.invoke('fs:readMediaFile', dirPath, fileName),
  loadDefaultLibrary: () => ipcRenderer.invoke('fs:loadDefaultLibrary'),
  saveLibraryIndex: (dirPath, indexData) =>
    ipcRenderer.invoke('fs:saveLibraryIndex', dirPath, indexData),
  saveMediaFile: (dirPath, fileName, bytes) =>
    ipcRenderer.invoke('fs:saveMediaFile', dirPath, fileName, bytes),
  deleteMediaFiles: (dirPath, fileNames) =>
    ipcRenderer.invoke('fs:deleteMediaFiles', dirPath, fileNames),
  exportDirectory: (sourceDir, destDir) =>
    ipcRenderer.invoke('fs:exportDirectory', sourceDir, destDir),
});
