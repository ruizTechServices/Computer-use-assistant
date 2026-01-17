# Comprehensive Test Checklist for Nucleus Bot

This document outlines the recommended testing strategy for the Nucleus Bot codebase. Given the application's nature (system access, AI interaction, filesystem operations), a robust testing suite is critical for security and stability.

## 1. Unit Tests (Services)

These tests isolate individual services, mocking external dependencies (Electron, FS, API calls).

### `src/renderer/components/MessageBubble.tsx`
*   **Sanitization & formatting**
    *   [x] Verify renderer strips unsafe tags from rendered message HTML (DOMPurify).
    *   [ ] Verify markdown-lite formatting renders code blocks, inline code, bold/italic, and line breaks as expected.
    *   [ ] Verify tool call metadata renders name/status/command text without interpreting HTML.

### `src/services/bash.service.ts`
*   **Command Validation (`validateCommand`)**
    *   [ ] Verify `SAFE_COMMANDS` return `valid=true`, `requiresConfirmation=false`, `riskLevel='safe'`.
    *   [ ] Verify `BLOCKED_PATTERNS` short-circuit as blocked/high risk (e.g., `rm -rf /`, `| sh`, backticks, command substitution).
    *   [ ] Verify `BLOCKED_COMMANDS` reject base commands (e.g., `sudo`, `format`) and honor `allowBlockedCommandsWithConfirmation`.
    *   [ ] Verify `MODERATE_RISK_COMMANDS` require confirmation unless `securityMode === 'autonomous'`.
    *   [ ] Verify unknown commands set `riskLevel='moderate'` and only `confirm-all` mode requires confirmation.
    *   [ ] Verify base command extraction handles env prefixes, absolute paths, and separators (`|`, `;`, `&`).
*   **Execution (`execute` / `executeAsync`)**
    *   [ ] Verify `execute` returns `REQUIRES_CONFIRMATION` without invoking `execSync` when validation demands approval.
    *   [ ] Verify successful execution returns stdout, honors `workingDirectory`, and populates `executionTime`.
    *   [ ] Verify failures propagate stderr/message with `success=false`.
    *   [ ] Verify `execSync` options use 30s timeout and 1MB maxBuffer, and `skipValidation` bypasses validation for pre-approved commands.
    *   [ ] Verify `executeAsync` enforces validation (no skipValidation), streams stdout via callback, applies 60s timeout, and returns aggregated output/error with success based on exit code.
*   **Logging & helpers**
    *   [ ] Verify `logExecution` writes timestamp + CWD to `bash-executions.log`; `getRecentLogs` returns most recent lines; `clearLogs` empties the log.
    *   [ ] Verify `wouldRequireConfirmation` / `getRiskLevel` mirror `validateCommand` across safe, moderate, and blocked cases.

### `src/services/filesystem.service.ts`
*   **Path Security (CRITICAL)**
    *   [ ] **Security**: Verify `writeFile` expands `~`, defaults relative paths to `Desktop` under the home directory, creates parent dirs, and rejects any path escaping home (absolute or traversal).
    *   [ ] **Security**: Verify `readFile` rejects paths outside home (including relative paths resolving outside), lists directory contents when given a directory, and truncates files >50k characters.
    *   [ ] Verify `writeFile` returns the resolved path/message and does not overwrite outside home even with `../` or drive-root inputs.
*   **Conversation Management**
    *   [ ] `createConversation`: Verify date-based directory creation (YYYY/MM/DD), file naming (`slug-<id>.md`), frontmatter fields (id/title/created/updated/tags/summary), and index entry writes the path.
    *   [ ] `loadConversation`: Verify parsing `## User` / `## Assistant` sections into messages with timestamps sourced from frontmatter.
    *   [ ] `appendToConversation`: Verify `updated` timestamp, summary regeneration, index update, and file rename when title changes from default.
    *   [ ] `appendToConversation`: Verify tool call rendering (JSON input), output truncation at 500 chars, and index path update after renames.
*   **Search & Indexing**
    *   [ ] `searchConversations`: Verify case-insensitive search across markdown files returns <=5 JSON snippets and respects date ranges (`today`, `week`/`month` paths, `YYYY-MM[-DD]`).
    *   [ ] `listConversations`: Verify sorting by `updated` desc and limit behavior (default 20).
    *   [ ] `updateIndex`/`findInIndex`/`getConversationPath`: Verify index dedupes by id, saves to `index/chat-index.json`, and returns stored paths even if the file is missing.

### `src/services/config.service.ts`
*   **Initialization & storage**
    *   [ ] Verify `initialize` migrates `.gio-assistant` -> `.nucleus-bot` only when target is missing and ensures `BASE/CHATS/INDEX/LOGS` directories.
    *   [ ] Verify config file creation with `DEFAULT_CONFIG` when absent.
*   **Configuration**
    *   [ ] Verify `loadConfig` merges `DEFAULT_CONFIG` with stored values and falls back to defaults on parse errors.
    *   [ ] Verify `saveConfig` merges updates and persists JSON; `setApiKey`/`clearApiKey`/`setSecurityMode` write through even though they do not await `saveConfig`.
    *   [ ] Verify `hasApiKey`/`needsSetup` behavior when `subscriptionActive` is true vs. API key present/absent.
*   **Subscription placeholders**
    *   [ ] Verify `checkSubscription`/`activateSubscription`/`cancelSubscription` return and persist the stored subscription flags.

### `src/services/claude-api.service.ts`
*   **Client & context**
    *   [ ] Verify `ensureClient` throws when API key is missing and `reinitializeClient` resets the client after key changes.
    *   [ ] Verify `buildSystemPrompt` reflects config (security mode, auto-open flag, paths, date) and `trimMessagesForContext` preserves tool_use/tool_result pairs while enforcing token/message limits.
    *   [ ] Verify `sanitizeToolResult` redacts `base64` fields and truncates oversized strings/JSON.
*   **Tool use loop**
    *   [ ] Mock `Anthropic` client: `sendMessage` uses filesystem history, handles `tool_use` stop reasons until a text response, and appends the exchange (including `toolCalls`) to filesystem.
    *   [ ] Verify multiple tool calls in a single turn are executed in order and aggregated into `toolCalls`.
*   **Tool Routing**
    *   [ ] `bash`: validate via `BashService`, mark rejected on invalid commands, require confirmation when needed, and execute with `skipValidation=true` after approval.
    *   [ ] `read_file`/`search_chat_history`/`list_recent_chats`: delegate to `FilesystemService` and return JSON strings.
    *   [ ] `write_file`: delegate to `FilesystemService`, honor `open_after_create` vs. `autoOpenCreatedFiles`, and include `openPath` errors in the message.
    *   [ ] `capture_screen`: enforce `allowScreenCapture`, request confirmation when disabled, persist consent timestamp, and honor blur/save defaults.
*   **Confirmation Flow**
    *   [ ] Verify `requestToolConfirmation` triggers `onToolConfirmationNeeded`, stages pending confirmations, auto-rejects after 60s, and rejects when no handler is registered.
    *   [ ] Verify `handleToolConfirmationResponse` resolves and clears pending confirmations.

### `src/services/local-server.service.ts`
*   **Server lifecycle**
    *   [ ] Verify `start` binds to `LOCAL_SERVER_PORT`, retries with incremented port on `EADDRINUSE`, and `getUrl` reflects the active port; `stop` closes the server.
*   **HTML Rendering**
    *   [ ] Verify markdown-to-HTML conversion then `sanitizeViewerHtml` removes disallowed tags/attributes while preserving allowed ones; frontmatter fields are escaped.
    *   [x] Verify XSS protection in rendered HTML (sanitization of user input).
*   **Routes**
    *   [ ] Verify `/conversation/:id` renders conversations from filesystem and returns 404 page when missing.
    *   [ ] Verify `/` lists up to 50 conversations using `listConversations` ordering.
    *   [ ] Verify `/raw/:id` serves markdown content or 404 when file is missing.

## 2. Integration Tests

These tests cover the interaction between multiple services.

*   **Chat Loop**:
    *   [ ] Simulate a User -> Claude -> Tool Call (e.g., bash) -> Tool Output -> Claude -> Final Response flow, ensuring validation/confirmation paths are respected.
    *   [ ] Verify the exchange (messages + toolCalls) persists to markdown and `chat-index.json`, and `local-server` can render it.
*   **Config & Services**:
    *   [ ] Verify changing `securityMode` or `allowBlockedCommandsWithConfirmation` updates `BashService.validateCommand` behavior immediately.
    *   [ ] Verify toggling `allowScreenCapture` or `autoOpenCreatedFiles` affects tool behavior in `claude-api.service`.
*   **Filesystem & Index**:
    *   [ ] Create a conversation, append messages (including tool calls), and verify `LocalServerService` serves updated content and the index reflects renamed titles.

## 3. End-to-End (E2E) Tests (Electron)

Using Playwright or Spectron to test the actual application window.

*   **App Lifecycle**:
    *   [ ] Verify app launches, starts the local server, and loads the main window; Tray icon and context menu are present.
*   **UI Interactions**:
    *   [ ] Verify sending a message updates the chat UI and history sidebar loads recent conversations.
    *   [ ] Verify the confirmation overlay appears on tool confirmation IPC and allow/deny responses unblock the pending tool.
    *   [ ] Verify settings updates (security mode, auto-open created files, allow screen capture) persist to backend and impact subsequent tool use.
*   **System Integration**:
    *   [ ] Verify "Open in browser" opens the rendered conversation page from the local server.
    *   [ ] Verify `write_file` creates files under Desktop by default and only triggers the OS file opener when `open_after_create` is true or config enables auto-open.

## 4. Security Audit Checklist

*   [ ] **Command Injection**: Attempt to execute `echo hello; rm -rf /` or pipe to `sh` to confirm `BLOCKED_PATTERNS` catch chained/piped payloads.
*   [ ] **Path Traversal**: Attempt to read outside the home directory (e.g., `../../../windows/system32/drivers/etc/hosts`) and write outside home via `write_file`.
*   [ ] **Prompt Injection**: Attempt to override system prompt instructions and confirm security mode + tool policies remain enforced.
*   [ ] **Screen Capture Consent**: Ensure `capture_screen` cannot run without approval when disabled in config.

## 5. Recommended Tools

*   **Test Runner**: `jest` or `vitest` (fast, good TS support).
*   **Mocking**: `sinon` or built-in Jest mocks.
*   **E2E**: `playwright-electron` (modern, robust).
