// =============================================================================
// WORKSPACE SANDBOX - nucleus-bot
// Restricts filesystem access to ~/.nucleus-bot
// =============================================================================

import * as path from 'path';
import * as os from 'os';
import { BASE_PATH, SCRATCH_PATH } from '../shared/constants';

class WorkspaceSandbox {
  private basePath: string;

  constructor() {
    this.basePath = path.resolve(BASE_PATH);
  }

  isPathAllowed(targetPath: string): boolean {
    const resolved = path.resolve(targetPath);
    const relative = path.relative(this.basePath, resolved);
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
  }

  resolveSafePath(inputPath: string): string | null {
    if (!inputPath.trim()) {
      return null;
    }

    const homeDir = os.homedir();
    let expanded = inputPath;

    if (expanded.startsWith('~')) {
      expanded = path.join(homeDir, expanded.slice(1));
    }

    const absolute = path.isAbsolute(expanded)
      ? expanded
      : path.join(SCRATCH_PATH, expanded);

    const resolved = path.resolve(absolute);
    if (!this.isPathAllowed(resolved)) {
      return null;
    }

    return resolved;
  }
}

export const workspaceSandbox = new WorkspaceSandbox();
