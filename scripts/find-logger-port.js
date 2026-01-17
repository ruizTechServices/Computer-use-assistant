const net = require('net');

const DEFAULT_START = 0; // 0 = let the OS pick an ephemeral port
const DEFAULT_TRIES = 50;

function checkPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '127.0.0.1');
  });
}

async function findOpenPort({
  start = DEFAULT_START,
  tries = DEFAULT_TRIES,
} = {}) {
  if (start === 0) {
    return new Promise((resolve) => {
      const server = net.createServer();
      server.once('error', () => resolve(null));
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : null;
        server.close(() => resolve(port));
      });
    });
  }

  for (let i = 0; i < tries; i += 1) {
    const port = start + i;
    // eslint-disable-next-line no-await-in-loop
    const ok = await checkPort(port);
    if (ok) {
      return port;
    }
  }
  return null;
}

async function runCli() {
  const start = Number.parseInt(process.env.FORGE_LOGGER_PORT_START || String(DEFAULT_START), 10);
  const tries = Number.parseInt(process.env.FORGE_LOGGER_PORT_TRIES || String(DEFAULT_TRIES), 10);
  const port = await findOpenPort({ start, tries });
  if (!port) {
    console.error(`[find-logger-port] No open port found in range ${start}-${start + tries - 1}`);
    process.exit(1);
  }
  console.log(port);
}

if (require.main === module) {
  runCli();
}

module.exports = {
  findOpenPort,
};
