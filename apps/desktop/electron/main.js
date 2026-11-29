// Electron entrypoint shape. Packaged builds wire this to the desktop shell; tests use the injectable shell model.
import{app,BrowserWindow,Tray,nativeImage}from'electron';
export function createMainWindow(){const win=new BrowserWindow({width:1280,height:820,webPreferences:{contextIsolation:true,nodeIntegration:false}});win.loadURL('https://flotilla.local');return win}
export function createTray(){return new Tray(nativeImage.createEmpty())}
void app;
