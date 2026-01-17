const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { findOpenPort } = require('./find-logger-port');

async function main() {
  const loggerPort = await findOpenPort({
    start: Number.parseInt(process.env.FORGE_LOGGER_PORT_START || '0', 10),
    tries: Number.parseInt(process.env.FORGE_LOGGER_PORT_TRIES || '50', 10),
  });

  if (!loggerPort) {
    console.error('[start-with-free-port] Could not find a free logger port.');
    process.exit(1);
  }

  const devServerPort = await findOpenPort({
    start: Number.parseInt(process.env.FORGE_DEV_SERVER_PORT_START || '0', 10),
    tries: Number.parseInt(process.env.FORGE_DEV_SERVER_PORT_TRIES || '50', 10),
  });

  if (!devServerPort) {
    console.error('[start-with-free-port] Could not find a free renderer dev server port.');
    process.exit(1);
  }

  const forgeCmd = process.platform === 'win32' ? 'electron-forge.cmd' : 'electron-forge';
  const forgeBin = path.join(process.cwd(), 'node_modules', '.bin', forgeCmd);

  let command = forgeBin;
  const spawnArgs = ['start'];

  if (!fs.existsSync(forgeBin)) {
    command = 'npx';
    spawnArgs.unshift('electron-forge');
  }
  const env = {
    ...process.env,
    FORGE_LOGGER_PORT: String(loggerPort),
    FORGE_DEV_SERVER_PORT: String(devServerPort),
  };

  console.log(`[start-with-free-port] Using logger port ${loggerPort}, dev server port ${devServerPort}`);

  const useShell = process.platform === 'win32' && command.toLowerCase().endsWith('.cmd');

  const child = spawn(command, spawnArgs, {
    stdio: 'inherit',
    env,
    cwd: path.resolve(__dirname, '..'),
    shell: useShell,
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
    } else {
      process.exit(code ?? 0);
    }
  });
}

main().catch((err) => {
  console.error('[start-with-free-port] Unexpected error:', err);
  process.exit(1);
});
