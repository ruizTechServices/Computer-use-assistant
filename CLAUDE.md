# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Nucleus Bot** is an Electron desktop AI assistant with multi-provider LLM support (Claude, OpenAI, Ollama), filesystem-based chat history, and agentic capabilities (bash execution, file operations, screenshots). Includes a credit/subscription system via Supabase.

## Commands

```bash
npm start              # Development mode (uses scripts/start-with-free-port.js)
npm run lint           # ESLint on src/ (TypeScript/TSX)
npm test               # Vitest test runner
npm run make           # Build installers for all platforms
npm run package        # Package without building installers
```

## Architecture

### Layer Structure

```
Renderer (React) → IPC (preload.ts contextBridge) → Main Process → Services
```

### Key Directories

- `src/main/` - Electron main process: window management, IPC handlers, tray
- `src/renderer/` - React UI: components, hooks, styles
- `src/services/` - Business logic layer (all LLM, auth, filesystem operations)
- `src/shared/` - TypeScript types, constants, IPC channel definitions

### Service Responsibilities

| Service | Purpose |
|---------|---------|
| `llm-provider.service.ts` | Routes requests to Claude/OpenAI/Ollama/Nucleus based on auth mode |
| `claude-api.service.ts` | Claude SDK integration + tool definitions and orchestration |
| `openai.service.ts` | GPT integration (must mirror tool definitions from claude-api) |
| `ollama.service.ts` | Local model support via localhost:11434 |
| `auth.service.ts` | Supabase auth + OAuth + Nucleus API for credits/subscription |
| `bash.service.ts` | Command execution with security validation |
| `filesystem.service.ts` | Markdown chat storage with YAML frontmatter + indexing |
| `config.service.ts` | Persists AppConfig to ~/.nucleus-bot/config.json |
| `screen-capture.service.ts` | Screenshot tool with consent flow |

### Data Storage

All data at `~/.nucleus-bot/`:
- `config.json` - App configuration
- `auth-state.json` - Session tokens
- `chats/YYYY/MM/DD/*.md` - Conversations as markdown with frontmatter
- `index/chat-index.json` - Searchable conversation index
- `logs/bash-executions.log` - Command audit trail

### IPC Communication

Channels defined in `src/shared/ipc-channels.ts`. Pattern:
1. Add channel constant to `ipc-channels.ts`
2. Add handler in `src/main/index.ts`
3. Expose via `contextBridge` in `src/main/preload.ts`
4. Call via `window.electronAPI.*` in React components

### Tool Confirmation Flow

1. Service initiates tool call
2. Main process emits `'tool-confirmation-request'` IPC
3. React renderer shows modal
4. User approves/rejects via `'tool-confirmation-response'`
5. Main process executes or cancels

## Adding New Tools

1. Define tool schema in `claude-api.service.ts` → `defineTools()`:
```typescript
{
  name: 'my_tool',
  description: 'What this tool does',
  input_schema: {
    type: 'object',
    properties: { param: { type: 'string', description: '...' } },
    required: ['param']
  }
}
```

2. Implement in `executeSingleTool()` case statement

3. Mirror implementation in `openai.service.ts` and `ollama.service.ts` for multi-provider support

## Security Model

Command classification in `bash.service.ts`:
- **SAFE**: `ls, cat, dir, pwd, whoami, date, echo` - no confirmation
- **MODERATE**: `open, curl, cp, mv, git, npm` - confirmation in "confirm-risky" mode
- **BLOCKED**: `sudo, rm -rf /, shutdown, passwd` - always denied

Security modes (set in config):
- `'autonomous'` - Execute all without asking
- `'confirm-risky'` - Confirm moderate-risk commands (default)
- `'confirm-all'` - Confirm everything

## Auth Modes

- `'own_keys'` - User provides API keys directly
- `'credits'` - Pay-per-use through Nucleus API
- `'subscription'` - Monthly/yearly via Stripe

## TypeScript Path Aliases

Defined in `tsconfig.json`:
- `@/*` → `src/*`
- `@services/*` → `src/services/*`
- `@shared/*` → `src/shared/*`
- `@renderer/*` → `src/renderer/*`

## Known Issues

From `recent_note.md`:
- Supabase credentials hardcoded in `auth.service.ts`
- Auth tokens stored in plaintext at `auth-state.json`
- Credits/subscription mode doesn't persist chat history to markdown
- `execSync` in bash service blocks main thread
- `rm`, `Remove-Item` not properly classified in command guardrails
