require('ts-node/register/transpile-only');

const path = require('path');
const webpack = require('webpack');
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

async function run() {
  const rendererOptions = webpackPlugin.allRendererOptions[0];
  const rendererConfigs = await webpackPlugin.configGenerator.getRendererConfig(rendererOptions);

  webpack(rendererConfigs, (err, stats) => {
    if (err) {
      console.error('Webpack error:', err);
      process.exit(1);
    }
    console.log(
      stats.toString({
        colors: true,
        errorDetails: true,
        warnings: true,
      })
    );
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
