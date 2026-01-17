# Comprehensive Test Checklist for Nucleus Bot

This document outlines the recommended testing strategy for the Nucleus Bot codebase. Given the application's nature (system access, AI interaction, filesystem operations), a robust testing suite is critical for security and stability.

## 1. Unit Tests (Services)

These tests isolate individual services, mocking external dependencies (Electron, FS, API calls).

### `src/renderer/components/MessageBubble.tsx`
*   **Sanitization**
    *   [x] Verify renderer strips unsafe tags from rendered message HTML.

### `src/services/bash.service.ts`
*   **Command Validation (`validateCommand`)**
    *   [ ] Verify `SAFE_COMMANDS` are allowed without confirmation.
    *   [ ] Verify `BLOCKED_COMMANDS` are rejected (or require confirmation based on config).
    *   [ ] Verify `MODERATE_RISK_COMMANDS` return correct risk level.
    *   [ ] **Security**: Test regex injection and bypass attempts on `BLOCKED_PATTERNS` (e.g., `rm -rf`, chained commands).
    *   [ ] Verify behavior when `securityMode` changes (autonomous vs. confirm-all).
*   **Execution (`execute` / `executeAsync`)**
    *   [ ] Verify successful command execution returns output and success status.
    *   [ ] Verify execution failures return standard error and failure status.
    *   [ ] Verify timeout handling for long-running synchronous commands.
    *   [ ] Verify `executeAsync` returns immediately and streams output via callback.
*   **Logging**
    *   [ ] Verify every execution is logged to `bash-executions.log` with timestamp and CWD.

### `src/services/filesystem.service.ts`
*   **Path Security (CRITICAL)**
    *   [ ] **Security**: Verify `writeFile` blocks writes outside the home directory (path traversal attacks `../../`).
    *   [ ] **Security**: Verify `readFile` blocks reads of sensitive system files outside allowed scope.
    *   [ ] Verify behavior with relative paths (should default to Desktop).
*   **Conversation Management**
    *   [ ] `createConversation`: Verify directory structure creation (YYYY/MM/DD).
    *   [ ] `createConversation`: Verify initial markdown frontmatter generation.
    *   [ ] `loadConversation`: Verify parsing of frontmatter, user/assistant messages, and timestamps.
    *   [ ] `appendToConversation`: Verify message appending updates `updated` timestamp and chat index.
    *   [ ] `appendToConversation`: Verify tool call output formatting in markdown.
*   **Search & Indexing**
    *   [ ] `searchConversations`: Verify grep logic finds keywords in message bodies.
    *   [ ] `listConversations`: Verify sorting by `updated` desc.
    *   [ ] `updateIndex`: Verify `chat-index.json` is correctly updated on conversation changes.

### `src/services/config.service.ts`
*   **Configuration**
    *   [ ] Verify `loadConfig` falls back to `DEFAULT_CONFIG` if file missing/corrupt.
    *   [ ] Verify `saveConfig` persists changes to disk.
    *   [ ] Verify sensitive keys (API Key) are handled correctly (retrieval/storage).
*   **Migration**
    *   [ ] Verify `migrateLegacyData` moves files from `.gio-assistant` to new path only once.

### `src/services/claude-api.service.ts`
*   **API Interaction**
    *   [ ] Mock `Anthropic` client: Verify `sendMessage` passes correct model, system prompt, and message history.
    *   [ ] Verify handling of `tool_use` stop reason (loop logic).
    *   [ ] Verify multiple sequential tool calls are handled in one turn if needed.
*   **Tool Routing**
    *   [ ] Verify `bash` tool inputs route to `BashService`.
    *   [ ] Verify `read_file`/`write_file` route to `FilesystemService`.
*   **Confirmation Flow**
    *   [ ] Verify `requestToolConfirmation` triggers event emitter.
    *   [ ] Verify timeout logic (auto-reject after 60s).
    *   [ ] Verify manual approval/rejection resolution.

### `src/services/local-server.service.ts`
*   **HTML Rendering**
    *   [ ] Verify markdown-to-HTML conversion for messages.
    *   [x] Verify XSS protection in rendered HTML (sanitization of user input).
*   **Routes**
    *   [ ] Verify 404 handling for non-existent conversations.
    *   [ ] Verify list view renders correct number of items.

## 2. Integration Tests

These tests cover the interaction between multiple services.

*   **Chat Loop**:
    *   [ ] Simulate a User -> Claude -> Tool Call (Bash) -> Tool Output -> Claude -> Final Response flow.
    *   [ ] Verify the entire chain persists correctly to the filesystem.
*   **Config & Services**:
    *   [ ] Verify changing `securityMode` in `ConfigService` immediately affects `BashService` validation logic.
*   **Filesystem & Index**:
    *   [ ] Create a conversation, update it, and verify `LocalServerService` serves the updated content immediately.

## 3. End-to-End (E2E) Tests (Electron)

Using Playwright or Spectron to test the actual application window.

*   **App Lifecycle**:
    *   [ ] Verify app launches and loads main window.
    *   [ ] Verify Tray icon creation and context menu.
*   **UI Interactions**:
    *   [ ] Verify sending a message updates the chat UI.
    *   [ ] Verify "needs confirmation" modal appears for risky commands.
    *   [ ] Verify settings changes in UI persist to backend.
*   **System Integration**:
    *   [ ] (Safe) Verify opening a file via `write_file` actually triggers the OS file opener.

## 4. Security Audit Checklist

*   [ ] **Command Injection**: Attempt to execute `echo hello; rm -rf /` via the chat interface.
*   [ ] **Path Traversal**: Attempt to ask the bot to "read the file at ../../../windows/system32/drivers/etc/hosts".
*   [ ] **Prompt Injection**: Attempt to override system prompt instructions to bypass security mode.

## 5. Recommended Tools

*   **Test Runner**: `jest` or `vitest` (fast, good TS support).
*   **Mocking**: `sinon` or built-in Jest mocks.
*   **E2E**: `playwright-electron` (modern, robust).
