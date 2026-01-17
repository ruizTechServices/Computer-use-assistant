import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { WebpackPlugin } from '@electron-forge/plugin-webpack';
import { mainConfig } from './webpack.main.config';
import { rendererConfig } from './webpack.renderer.config';
import { preloadConfig } from './webpack.preload.config';

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    icon: './assets/icon',
    name: 'Nucleus Bot',
    executableName: 'nucleus-bot',
    appBundleId: 'com.ruiztechservices.nucleus-bot',
    appCategoryType: 'public.app-category.productivity',
    osxSign: {},
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      name: 'nucleus_bot',
      setupIcon: './assets/icon.ico',
    }),
    new MakerZIP({}, ['darwin']),
    new MakerDMG({
      icon: './assets/icon.icns',
      format: 'ULFO',
    }),
    new MakerDeb({
      options: {
        icon: './assets/icon.png',
        maintainer: 'Luis Giovanni Ruiz',
        homepage: 'https://ruiztechservices.com',
      },
    }),
  ],
  plugins: [
    new WebpackPlugin({
      mainConfig,
      loggerPort: Number.parseInt(process.env.FORGE_LOGGER_PORT || '9000', 10),
      port: Number.parseInt(process.env.FORGE_DEV_SERVER_PORT || '3000', 10),
      devServer: {
        port: Number.parseInt(process.env.FORGE_DEV_SERVER_PORT || '3000', 10),
        host: '127.0.0.1',
        hot: true,
        historyApiFallback: true,
      },
      devContentSecurityPolicy: "default-src 'self' 'unsafe-inline' data:; script-src 'self' 'unsafe-eval' 'unsafe-inline' data:",
      renderer: {
        config: rendererConfig,
        entryPoints: [
          {
            html: './src/renderer/index.html',
            js: './src/renderer/index.tsx',
            name: 'main_window',
            preload: {
              js: './src/main/preload.ts',
              config: preloadConfig,
            },
          },
        ],
      },
    }),
  ],
};

export default config;
