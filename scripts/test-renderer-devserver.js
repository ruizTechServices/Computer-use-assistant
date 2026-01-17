require('ts-node/register/transpile-only');

const path = require('path');
const webpack = require('webpack');
const WebpackDevServer = require('webpack-dev-server');
const { WebpackPlugin } = require('@electron-forge/plugin-webpack');

const forgeConfigModule = require(path.resolve(__dirname, '..', 'forge.config'));
const forgeConfig = forgeConfigModule.default || forgeConfigModule;

const webpackPlugin = forgeConfig.plugins.find(
  (p) => p instanceof WebpackPlugin || p.name === 'webpack'
);

if (!webpackPlugin) {
  console.error('Webpack plugin not found in forge.config.ts');
  process.exit(1);
}

webpackPlugin.init(path.resolve(__dirname, '..'));

async function main() {
  const rendererOptions = webpackPlugin.allRendererOptions[0];
  const rendererConfigs = await webpackPlugin.configGenerator.getRendererConfig(rendererOptions);

  const compiler = webpack(rendererConfigs);
  compiler.hooks.done.tap('diagnose', (stats) => {
    console.log('Renderer compile done');
    console.log(
      stats.toString({
        colors: true,
        errorDetails: true,
        warnings: true,
      })
    );
  });

  const devServer = new WebpackDevServer(webpackPlugin.devServerOptions(), compiler);
  console.log('Starting standalone renderer dev server...');
  const startPromise = devServer.start();

  const startTimeout = setTimeout(() => {
    console.log('Dev server start is still pending after 5s...');
  }, 5000);

  await startPromise;
  clearTimeout(startTimeout);
  console.log('Dev server started.');

  // Stop after a short delay to avoid hanging
  setTimeout(async () => {
    await devServer.stop();
    console.log('Dev server stopped.');
    process.exit(0);
  }, 5000);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
