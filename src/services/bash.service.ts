// =============================================================================
// BASH SERVICE - nucleus-bot
// Executes bash commands with security validation and logging
// =============================================================================

import { execSync, exec } from 'child_process';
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
  LOGS_PATH 
} from '../shared/constants';
import { configService } from './config.service';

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

    try {
      const options: { 
        encoding: BufferEncoding; 
        timeout: number; 
        maxBuffer: number;
        cwd?: string;
      } = {
        encoding: 'utf-8',
        timeout: 30000,  // 30 second timeout
        maxBuffer: 1024 * 1024,  // 1MB output limit
      };

      if (workingDirectory) {
        options.cwd = workingDirectory;
      }

      const output = execSync(command, options);

      return {
        success: true,
        output: output.toString(),
        command,
        executionTime: Date.now() - startTime,
      };
    } catch (error: unknown) {
      const err = error as { message?: string; stderr?: string };
      return {
        success: false,
        output: '',
        error: err.message || err.stderr || 'Unknown error',
        command,
        executionTime: Date.now() - startTime,
      };
    }
  }

  // Execute with async (non-blocking) for long-running commands
  async executeAsync(
    command: string,
    workingDirectory?: string,
    onOutput?: (data: string) => void
  ): Promise<BashExecutionResult> {
    const startTime = Date.now();
    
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

    this.logExecution(command, workingDirectory);

    return new Promise((resolve) => {
      const options: { cwd?: string; timeout: number } = { timeout: 60000 };
      if (workingDirectory) {
        options.cwd = workingDirectory;
      }

      let output = '';
      let errorOutput = '';

      const child = exec(command, options);

      child.stdout?.on('data', (data: string) => {
        output += data;
        onOutput?.(data);
      });

      child.stderr?.on('data', (data: string) => {
        errorOutput += data;
      });

      child.on('close', (code) => {
        resolve({
          success: code === 0,
          output: output || errorOutput,
          error: code !== 0 ? errorOutput : undefined,
          command,
          executionTime: Date.now() - startTime,
        });
      });

      child.on('error', (err) => {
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
}

// Export singleton instance
export const bashService = new BashService();
