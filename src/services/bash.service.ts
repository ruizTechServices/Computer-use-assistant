// =============================================================================
// BASH SERVICE - nucleus-bot
// Executes bash commands with security validation and logging
// =============================================================================

import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { 
  BashValidationResult, 
  BashExecutionResult,
  SecurityMode 
} from '../shared/types';
import { 
  SAFE_COMMANDS, 
  MODERATE_RISK_COMMANDS, 
  BLOCKED_COMMANDS,
  BLOCKED_PATTERNS,
  LOGS_PATH,
  BASE_PATH
} from '../shared/constants';
import { configService } from './config.service';
import { workspaceSandbox } from './sandbox.service';

class BashService {
  private logPath: string;

  constructor() {
    this.logPath = path.join(LOGS_PATH, 'bash-executions.log');
  }

  // ---------------------------------------------------------------------------
  // Command Validation
  // ---------------------------------------------------------------------------

  validateCommand(command: string): BashValidationResult {
    const trimmedCommand = command.trim();
    
    // Check for blocked patterns first
    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(trimmedCommand)) {
        if (configService.getConfig().allowBlockedCommandsWithConfirmation) {
          return {
            valid: true,
            requiresConfirmation: true,
            reason: `Command contains blocked pattern: ${pattern}`,
            riskLevel: 'high',
          };
        }

        return {
          valid: false,
          requiresConfirmation: false,
          reason: `Command contains blocked pattern: ${pattern}`,
          riskLevel: 'blocked',
        };
      }
    }

    // Extract base command (first word)
    const baseCommand = this.extractBaseCommand(trimmedCommand);

    // Check if completely blocked
    if (BLOCKED_COMMANDS.includes(baseCommand)) {
      if (configService.getConfig().allowBlockedCommandsWithConfirmation) {
        return {
          valid: true,
          requiresConfirmation: true,
          reason: `Command '${baseCommand}' is blocked by default and requires confirmation`,
          riskLevel: 'high',
        };
      }

      return {
        valid: false,
        requiresConfirmation: false,
        reason: `Command '${baseCommand}' is blocked for security reasons`,
        riskLevel: 'blocked',
      };
    }

    // Check if safe
    if (SAFE_COMMANDS.includes(baseCommand)) {
      return {
        valid: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
      };
    }

    // Check if moderate risk
    if (MODERATE_RISK_COMMANDS.includes(baseCommand)) {
      const securityMode = configService.getSecurityMode();
      return {
        valid: true,
        requiresConfirmation: securityMode !== 'autonomous',
        riskLevel: 'moderate',
        reason: `Command '${baseCommand}' may modify system state`,
      };
    }

    // Unknown command - treat based on security mode
    const securityMode = configService.getSecurityMode();
    return {
      valid: true,
      requiresConfirmation: securityMode === 'confirm-all',
      riskLevel: 'moderate',
      reason: `Unknown command '${baseCommand}'`,
    };
  }

  private extractBaseCommand(command: string): string {
    // Handle pipes, redirects, etc.
    const firstPart = command.split(/[|;&]/)[0].trim();
    
    // Handle command substitution and get first word
    const words = firstPart.split(/\s+/);
    let baseCommand = words[0];

    // Handle env vars at start (e.g., "VAR=value command")
    if (baseCommand.includes('=') && words.length > 1) {
      baseCommand = words[1];
    }

    // Handle full paths
    if (baseCommand.includes('/')) {
      baseCommand = path.basename(baseCommand);
    }

    return baseCommand;
  }

  // ---------------------------------------------------------------------------
  // Command Execution
  // ---------------------------------------------------------------------------

  async execute(
    command: string, 
    workingDirectory?: string,
    skipValidation: boolean = false
  ): Promise<BashExecutionResult> {
    const startTime = Date.now();

    // Validate unless explicitly skipped (for confirmed commands)
    if (!skipValidation) {
      const validation = this.validateCommand(command);
      
      if (!validation.valid) {
        return {
          success: false,
          output: '',
          error: validation.reason,
          command,
          executionTime: Date.now() - startTime,
        };
      }

      if (validation.requiresConfirmation) {
        return {
          success: false,
          output: '',
          error: 'REQUIRES_CONFIRMATION',
          command,
          executionTime: Date.now() - startTime,
        };
      }
    }

    // Log execution
    this.logExecution(command, workingDirectory);

    const resolvedCwd = this.resolveWorkingDirectory(workingDirectory);
    if (resolvedCwd.error) {
      return {
        success: false,
        output: '',
        error: resolvedCwd.error,
        command,
        executionTime: Date.now() - startTime,
      };
    }

    return await this.spawnCommand(command, {
      cwd: resolvedCwd.cwd,
      timeoutMs: 30000,
      maxOutputBytes: 1024 * 1024,
    });
  }

  // Execute with async (non-blocking) for long-running commands
  async executeAsync(
    command: string,
    workingDirectory?: string,
    onOutput?: (data: string) => void
  ): Promise<BashExecutionResult> {
    const validation = this.validateCommand(command);
    if (!validation.valid) {
      return {
        success: false,
        output: '',
        error: validation.reason,
        command,
        executionTime: 0,
      };
    }

    this.logExecution(command, workingDirectory);
    const resolvedCwd = this.resolveWorkingDirectory(workingDirectory);
    if (resolvedCwd.error) {
      return {
        success: false,
        output: '',
        error: resolvedCwd.error,
        command,
        executionTime: 0,
      };
    }

    return await this.spawnCommand(
      command,
      {
        cwd: resolvedCwd.cwd,
        timeoutMs: 60000,
        maxOutputBytes: 2 * 1024 * 1024,
      },
      onOutput
    );
  }

  // ---------------------------------------------------------------------------
  // Logging
  // ---------------------------------------------------------------------------

  private logExecution(command: string, cwd?: string): void {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] CWD: ${cwd || 'default'} | CMD: ${command}\n`;
    
    try {
      fs.appendFileSync(this.logPath, logEntry);
    } catch (error) {
      console.error('Failed to log bash execution:', error);
    }
  }

  // ---------------------------------------------------------------------------
  // Utility Methods
  // ---------------------------------------------------------------------------

  // Get recent execution logs
  getRecentLogs(count: number = 50): string[] {
    try {
      if (!fs.existsSync(this.logPath)) {
        return [];
      }
      const content = fs.readFileSync(this.logPath, 'utf-8');
      const lines = content.trim().split('\n');
      return lines.slice(-count);
    } catch {
      return [];
    }
  }

  // Clear logs
  clearLogs(): void {
    try {
      fs.writeFileSync(this.logPath, '');
    } catch (error) {
      console.error('Failed to clear logs:', error);
    }
  }

  // Check if a command would require confirmation
  wouldRequireConfirmation(command: string): boolean {
    const validation = this.validateCommand(command);
    return validation.requiresConfirmation;
  }

  // Get risk assessment for a command
  getRiskLevel(command: string): BashValidationResult['riskLevel'] {
    const validation = this.validateCommand(command);
    return validation.riskLevel;
  }

  private resolveWorkingDirectory(workingDirectory?: string): { cwd?: string; error?: string } {
    if (!workingDirectory) {
      return { cwd: BASE_PATH };
    }

    const resolved = workspaceSandbox.resolveSafePath(workingDirectory);
    if (!resolved) {
      return { error: 'Error: Working directory must be within the workspace.' };
    }

    return { cwd: resolved };
  }

  private buildSafeEnv(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = {
      SYSTEMROOT: process.env.SYSTEMROOT,
      SystemRoot: process.env.SystemRoot,
      COMSPEC: process.env.COMSPEC,
      WINDIR: process.env.WINDIR,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      LANG: process.env.LANG,
      LC_ALL: process.env.LC_ALL,
      PATH: process.env.PATH,
      HOME: BASE_PATH,
      USERPROFILE: BASE_PATH,
      HOMEPATH: BASE_PATH,
    };

    // Remove undefined entries
    Object.keys(env).forEach((key) => {
      if (env[key] === undefined) {
        delete env[key];
      }
    });

    return env;
  }

  private spawnCommand(
    command: string,
    options: { cwd?: string; timeoutMs: number; maxOutputBytes: number },
    onOutput?: (data: string) => void
  ): Promise<BashExecutionResult> {
    const startTime = Date.now();
    const env = this.buildSafeEnv();

    return new Promise((resolve) => {
      let output = '';
      let errorOutput = '';
      let finished = false;

      const child = spawn(command, [], {
        cwd: options.cwd,
        env,
        shell: true,
        windowsHide: true,
      });

      const killWithError = (message: string) => {
        if (finished) return;
        finished = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({
          success: false,
          output: '',
          error: message,
          command,
          executionTime: Date.now() - startTime,
        });
      };

      const timeout = setTimeout(() => {
        killWithError('Command timed out');
      }, options.timeoutMs);

      child.stdout?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        output += chunk;
        onOutput?.(chunk);
        if (output.length + errorOutput.length > options.maxOutputBytes) {
          killWithError('Command output exceeded limit');
        }
      });

      child.stderr?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        errorOutput += chunk;
        if (output.length + errorOutput.length > options.maxOutputBytes) {
          killWithError('Command output exceeded limit');
        }
      });

      child.on('close', (code) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        resolve({
          success: code === 0,
          output: output || errorOutput,
          error: code === 0 ? undefined : errorOutput || `Command exited with code ${code}`,
          command,
          executionTime: Date.now() - startTime,
        });
      });

      child.on('error', (err) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        resolve({
          success: false,
          output: '',
          error: err.message,
          command,
          executionTime: Date.now() - startTime,
        });
      });
    });
  }
}

// Export singleton instance
export const bashService = new BashService();
