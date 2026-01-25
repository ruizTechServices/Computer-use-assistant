import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (value: string) => Buffer.from(value),
    decryptString: (value: Buffer) => value.toString(),
  },
}));

import { bashService } from '../services/bash.service';

describe('BashService.validateCommand', () => {
  it('allows safe commands without confirmation', () => {
    const result = bashService.validateCommand('ls');
    expect(result.valid).toBe(true);
    expect(result.requiresConfirmation).toBe(false);
    expect(result.riskLevel).toBe('safe');
  });

  it('flags moderate risk commands for confirmation', () => {
    const result = bashService.validateCommand('rm temp.txt');
    expect(result.valid).toBe(true);
    expect(result.requiresConfirmation).toBe(true);
    expect(result.riskLevel).toBe('moderate');
  });

  it('blocks rm -rf patterns', () => {
    const result = bashService.validateCommand('rm -rf /');
    expect(result.valid).toBe(false);
    expect(result.riskLevel).toBe('blocked');
  });

  it('treats unknown commands as moderate risk', () => {
    const result = bashService.validateCommand('cd /tmp');
    expect(result.valid).toBe(true);
    expect(result.riskLevel).toBe('moderate');
  });
});
