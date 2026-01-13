// =============================================================================
// TRAY MODULE - gio-assistant
// System tray icon and menu
// =============================================================================

import { Tray, Menu, nativeImage, app } from 'electron';
import * as path from 'path';

let tray: Tray | null = null;

export function createTray(toggleWindow: () => void): Tray {
  // Create tray icon (you'll need to add actual icon files)
  // For now, create a simple template image
  const iconPath = process.platform === 'darwin' 
    ? createMacOSIcon() 
    : createDefaultIcon();
  
  tray = new Tray(iconPath);
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show/Hide',
      click: toggleWindow,
    },
    {
      type: 'separator',
    },
    {
      label: 'Settings',
      click: () => {
        // Emit event to show settings
        // This will be handled by the renderer
      },
    },
    {
      label: 'View All Conversations',
      click: () => {
        const { shell } = require('electron');
        const { LOCAL_SERVER_PORT } = require('../shared/constants');
        shell.openExternal(`http://127.0.0.1:${LOCAL_SERVER_PORT}`);
      },
    },
    {
      type: 'separator',
    },
    {
      label: 'Quit',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setToolTip('Gio Assistant');
  tray.setContextMenu(contextMenu);

  // Click to toggle window
  tray.on('click', toggleWindow);

  return tray;
}

function createMacOSIcon(): Electron.NativeImage {
  // Create a simple template icon for macOS menu bar
  // In production, you'd use a proper .png file
  const size = 18;
  const canvas = `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="9" cy="9" r="7" fill="none" stroke="black" stroke-width="1.5"/>
      <circle cx="6" cy="8" r="1.5" fill="black"/>
      <circle cx="12" cy="8" r="1.5" fill="black"/>
      <path d="M 6 11 Q 9 14 12 11" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round"/>
    </svg>
  `;
  
  // Create from data URL
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(canvas).toString('base64')}`;
  const icon = nativeImage.createFromDataURL(dataUrl);
  icon.setTemplateImage(true);
  return icon;
}

function createDefaultIcon(): Electron.NativeImage {
  // Simple icon for Windows/Linux
  const size = 32;
  const canvas = `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" rx="6" fill="#3b82f6"/>
      <circle cx="10" cy="14" r="2.5" fill="white"/>
      <circle cx="22" cy="14" r="2.5" fill="white"/>
      <path d="M 10 20 Q 16 26 22 20" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
  `;
  
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(canvas).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl);
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
