const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('electronEnv', {
  platform: process.platform,
});
