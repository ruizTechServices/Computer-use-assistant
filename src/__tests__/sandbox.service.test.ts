import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { workspaceSandbox } from '../services/sandbox.service';
import { BASE_PATH, SCRATCH_PATH } from '../shared/constants';

describe('WorkspaceSandbox', () => {
  it('allows paths inside the workspace', () => {
    const allowed = workspaceSandbox.isPathAllowed(path.join(BASE_PATH, 'chats'));
    expect(allowed).toBe(true);
  });

  it('rejects paths outside the workspace', () => {
    const outside = path.resolve(BASE_PATH, '..');
    const allowed = workspaceSandbox.isPathAllowed(outside);
    expect(allowed).toBe(false);
  });

  it('resolves relative paths into scratch', () => {
    const resolved = workspaceSandbox.resolveSafePath('notes.txt');
    expect(resolved).toBe(path.resolve(path.join(SCRATCH_PATH, 'notes.txt')));
  });

  it('returns null for traversal outside workspace', () => {
    const resolved = workspaceSandbox.resolveSafePath('../../escape.txt');
    expect(resolved).toBeNull();
  });
});
