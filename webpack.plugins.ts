import type { WebpackPluginInstance } from 'webpack';
import ForkTsCheckerWebpackPlugin from 'fork-ts-checker-webpack-plugin';
import Dotenv from 'dotenv-webpack';

export const plugins: WebpackPluginInstance[] = [
  new ForkTsCheckerWebpackPlugin({
    logger: 'webpack-infrastructure',
    async: true, // Don't block webpack's emit
    typescript: {
      memoryLimit: 4096, // Increase memory limit
    },
  }),
  new Dotenv({
    systemvars: true, // Also load system env vars (for CI/CD)
  }) as unknown as WebpackPluginInstance,
];
