# Nucleus Bot - Development Roadmap

Consolidated action items from `CLAUDE.md`, `codebase_review.md`, and `filesystem_bashagent_review.md`.

---
NOTE: DO NOT CHANGE ANYTHING IN THIS FILE; ONLY MARK ITEMS AS COMPLETED

---

## Phase 1: Critical Security Fixes

### 1.1 Secure Credential Storage
- [x] Replace plaintext `auth-state.json` with Electron `safeStorage.encryptString()` / `decryptString()`
- [x] Encrypt API keys in `config.json` using `safeStorage`
- [x] Update `config.service.ts` to encrypt/decrypt on load/save
- [x] Remove hardcoded Supabase anon key from `auth.service.ts` (move to backend or runtime config)

**Files:** `auth.service.ts`, `config.service.ts`, `constants.ts`

### 1.2 Workspace Sandbox Implementation
- [x] Create `src/services/sandbox.service.ts` with `WorkspaceSandbox` class
- [x] Implement `isPathAllowed(path: string): boolean` - restrict to `~/.nucleus-bot/`
- [x] Implement `resolveSafePath(path: string): string | null`
- [x] Update `filesystem.service.ts` to use `WorkspaceSandbox` for `readFile()` and `writeFile()`
- [x] Enforce `cwd` must be within workspace in `bash.service.ts`

**Files:** `sandbox.service.ts` (new), `filesystem.service.ts`, `bash.service.ts`

### 1.3 Command Guardrails Completion
- [x] Add `rm`, `Remove-Item`, `del` to `MODERATE_RISK_COMMANDS` in `constants.ts`
- [x] Add `rm -rf` patterns to `BLOCKED_PATTERNS`
- [x] Remove `cd` from `SAFE_COMMANDS` (useless in subprocess context)
- [x] Add environment variable stripping in bash execution (remove `HOME`, `PATH` manipulation)

**Files:** `constants.ts`, `bash.service.ts`

### 1.4 Move bash execution off main thread
- [x] Replace `execSync` with `spawn` or `exec` (async)
- [x] Add proper timeout handling (currently 30s, 1MB buffer)
- [x] Ensure IPC doesn't block during long-running commands

**Files:** `bash.service.ts`, `main/index.ts`

---

## Phase 2: Backend Migration (Architecture Goal Compliance)

### 2.1 Disable "own_keys" Mode (Optional - for SaaS model)
- [x] Set `authMode` default to `'credits'` or `'subscription'` in `constants.ts`
- [x] Remove UI paths that collect API keys in `SetupView.tsx` and `SettingsView.tsx`
- [x] Update `llm-provider.service.ts` to always route through Nucleus API

**Files:** `constants.ts`, `SetupView.tsx`, `SettingsView.tsx`, `llm-provider.service.ts`

### 2.2 Move LLM Calls to Backend Only
- [x] Retire direct OpenAI/Anthropic SDK usage in Electron
- [x] Keep only `NUCLEUS_API_BASE` path in `llm-provider.service.ts`
- [ ] Ensure backend validates Supabase JWT before proxying LLM calls

**Files:** `openai.service.ts`, `claude-api.service.ts`, `llm-provider.service.ts`

### 2.3 Enforce PKCE Explicitly
- [x] Configure Supabase client with `auth: { flowType: 'pkce' }` in `auth.service.ts`
- [x] Update OAuth callback to exchange auth code (not tokens in URL)
- [ ] Verify server callback at `luis-ruiz.com/nucleus/auth/callback` handles PKCE

**Files:** `auth.service.ts`

---

## Phase 3: Chat Persistence & Logging

### 3.1 Fix Credits/Subscription Chat Persistence
- [x] Ensure proxied chat requests append to markdown history (currently vanishes)
- [x] Update `llm-provider.service.ts` to call `filesystemService.saveConversation()` after Nucleus API response

**Files:** `llm-provider.service.ts`, `filesystem.service.ts`

### 3.2 Tool Call Audit Logging
- [x] Create `src/services/tool-logger.service.ts` with `ToolLogger` class
- [x] Write JSONL to `logs/tool-calls.jsonl` with fields: `timestamp`, `tool_name`, `input`, `output`, `status`, `duration_ms`
- [x] Update `claude-api.service.ts:executeTools()` to call `ToolLogger.log()`
- [x] Add `logs/agent-turns.jsonl` for full turn audit

**Files:** `tool-logger.service.ts` (new), `claude-api.service.ts`

### 3.3 Workspace Directory Structure
- [x] Add constants to `constants.ts`:
  ```typescript
  export const ARTIFACTS_PATH = path.join(BASE_PATH, 'artifacts');
  export const MEMORY_PATH = path.join(BASE_PATH, 'memory');
  export const SCRATCH_PATH = path.join(BASE_PATH, 'scratch');
  ```
- [x] Update `config.service.ts:ensureDirectories()` to create new paths
- [x] Create `~/.nucleus-bot/README.md` on first run explaining workspace structure

**Files:** `constants.ts`, `config.service.ts`

---

## Phase 4: Agent Architecture Improvements

### 4.1 Decouple Agent Loop from Claude API
- [x] Create `src/services/agent-orchestrator.service.ts` with `AgentOrchestrator` class
- [x] Extract tool loop from `claude-api.service.ts:269-293`
- [x] Accept any LLM provider as input
- [x] Return structured `AgentTurnResult` type

**Files:** `agent-orchestrator.service.ts` (new), `claude-api.service.ts`, `llm-provider.service.ts`

### 4.2 Add Dry-Run Mode for File Writes
- [x] Add `preview: true` option to `write_file` tool schema
- [x] When preview enabled, return diff/content without writing
- [x] Show preview in UI for user approval before actual write

**Files:** `claude-api.service.ts`, `openai.service.ts`, `ollama.service.ts`, `ChatModal.tsx`

---

## Phase 5: UI Transparency

### 5.1 Display File Operations in UI
- [x] Add `filesRead: string[]` and `filesWritten: string[]` to tool call response type
- [x] Update `MessageBubble.tsx` to display files read/written per message
- [x] Show collapsible section for tool execution details

**Files:** `types.ts`, `MessageBubble.tsx`, `ChatModal.tsx`

### 5.2 Model/Provider Attribution
- [x] Ensure each message shows which model/provider was used
- [x] Display in message metadata (partially done, verify completeness)

**Files:** `MessageBubble.tsx`

---

## Phase 6: Distribution & Updates

### 6.1 Code Signing & Notarization
- [x] Configure code signing in `forge.config.ts` for Windows (Authenticode)
- [x] Configure notarization for macOS
- [x] Document signing process in README

**Files:** `forge.config.ts`, `README.md`

### 6.2 Auto-Update Strategy
- [x] Add `electron-updater` or configure Electron Forge publisher
- [x] Set up update server or GitHub Releases
- [x] Add update notification UI

**Files:** `package.json`, `forge.config.ts`, `main/index.ts`

---

## Phase 7: Database & Backend (Requires Backend Repo)

### 7.1 Add Supabase RLS Migrations
- [ ] Create `supabase/migrations/` directory
- [ ] Add `ALTER TABLE ... ENABLE RLS` for user tables
- [ ] Add policies using `auth.uid()` for row-level security
- [ ] Document RLS policies

**Location:** Backend/Supabase project (not in this repo)

### 7.2 Backend JWT Validation
- [ ] Verify Supabase JWTs on all Nucleus API endpoints
- [ ] Add rate limiting per user
- [ ] Implement LLM call proxying with usage tracking

**Location:** Backend repo at `luis-ruiz.com/api/nucleus`

---

## Phase 8: Testing & Documentation

### 8.1 Expand Test Coverage
- [x] Add unit tests for `sandbox.service.ts`
- [x] Add unit tests for `bash.service.ts` command classification
- [ ] Add integration tests for auth flow
- [x] Add tests for tool execution flow

**Files:** `src/__tests__/`

### 8.2 Documentation
- [x] Update README with security model details
- [x] Document workspace structure in app-generated README
- [x] Add contributing guidelines

**Files:** `README.md`

---

## Quick Reference: File Locations

| Issue | Primary File(s) |
|-------|-----------------|
| Hardcoded Supabase credentials | `src/services/auth.service.ts:17-24` |
| Plaintext token storage | `src/services/auth.service.ts`, `src/shared/constants.ts` |
| API keys in config | `src/services/config.service.ts:102` |
| Bash sandbox missing | `src/services/bash.service.ts:182-186` |
| Home directory too broad | `src/services/filesystem.service.ts:474, 538-541` |
| Tool outputs not persisted | `src/services/claude-api.service.ts:395-429` |
| Agent loop coupling | `src/services/claude-api.service.ts:269-293` |
| Command guardrails incomplete | `src/shared/constants.ts:47-64` |
| execSync blocking | `src/services/bash.service.ts:186` |

---

## Priority Matrix

| Priority | Items | Effort |
|----------|-------|--------|
| **P0 - Critical** | 1.1, 1.2, 1.3, 1.4 | High |
| **P1 - High** | 2.3, 3.1, 3.2 | Medium |
| **P2 - Medium** | 2.1, 2.2, 4.1, 5.1 | Medium-High |
| **P3 - Low** | 3.3, 4.2, 5.2, 6.x, 7.x, 8.x | Varies |

---

## Completion Checklist

- [x] All Phase 1 items complete (Security)
- [ ] All Phase 2 items complete (Backend Migration)
- [x] All Phase 3 items complete (Persistence)
- [x] All Phase 4 items complete (Architecture)
- [x] All Phase 5 items complete (UI)
- [x] All Phase 6 items complete (Distribution)
- [ ] All Phase 7 items complete (Database)
- [ ] All Phase 8 items complete (Testing)

**Target:** Phases 1-3 for MVP security compliance, Phases 4-8 for production readiness.
