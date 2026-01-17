import type { WebpackPluginInstance } from 'webpack';
import ForkTsCheckerWebpackPlugin from 'fork-ts-checker-webpack-plugin';

export const plugins: WebpackPluginInstance[] = [
  new ForkTsCheckerWebpackPlugin({
    logger: 'webpack-infrastructure',
    async: true, // Don't block webpack's emit
    typescript: {
      memoryLimit: 4096, // Increase memory limit
    },
  }),
];
