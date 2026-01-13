// =============================================================================
// RENDERER ENTRY - gio-assistant
// React application entry point
// =============================================================================

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';

console.log('[RENDERER] Starting renderer...');

const container = document.getElementById('root');
if (!container) {
  console.error('[RENDERER] Failed to find root element');
  throw new Error('Failed to find root element');
}

console.log('[RENDERER] Found root element, creating React root...');

try {
  const root = createRoot(container);
  console.log('[RENDERER] React root created, rendering App...');
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  console.log('[RENDERER] App rendered successfully');
} catch (error) {
  console.error('[RENDERER] Error rendering app:', error);
  container.innerHTML = `<div style="color: red; padding: 20px;">Error: ${error}</div>`;
}
