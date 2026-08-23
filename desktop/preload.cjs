const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("stockScannerDesktop", {
  isDesktop: true,
});
