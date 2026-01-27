# Filesystem + Bash Agent Architecture Review

## 1. Executive Summary

### ✅ What Already Matches the Filesystem+Bash Agent Architecture

1. **Files as source of truth for conversations**
   - Chat history stored as markdown files in `~/.nucleus-bot/chats/YYYY/MM/DD/slug-uuid.md`
   - Frontmatter metadata (id, title, created, updated, tags, summary)
   - Index maintained at `~/.nucleus-bot/index/chat-index.json`

2. **Bash/tool-first context retrieval**
   - `bash` tool allows `ls`, `find`, `grep`, `cat` for filesystem exploration
   - `search_chat_history` tool uses grep-like patterns
   - `read_file` tool for direct file access

3. **Command classification & security modes**
   - Three-tier classification: `SAFE_COMMANDS`, `MODERATE_RISK_COMMANDS`, `BLOCKED_COMMANDS`
   - Blocked patterns via regex (`BLOCKED_PATTERNS`)
   - Security modes: `autonomous`, `confirm-risky`, `confirm-all`

4. **Tool confirmation UI**
   - User approval dialog for risky commands
   - IPC channel `TOOL_CONFIRM_REQUEST` / `TOOL_CONFIRM_RESPONSE`

5. **Logging of bash executions**
   - Commands logged to `~/.nucleus-bot/logs/bash-executions.log`

6. **Provider abstraction**
   - [llm-provider.service.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/llm-provider.service.ts:0:0-0:0) routes between Claude, OpenAI, Ollama
   - Ollama support for local/offline models

---

### ❌ What Violates the Architecture

| Issue | Location | Problem |
|-------|----------|---------|
| **No isolated sandbox** | `bash.service.ts:186` | Commands run via `execSync` in the main Electron process, not in a sandbox |
| **No working directory confinement** | `bash.service.ts:182-184` | `cwd` can be set to any directory; no enforcement of workspace boundary |
| **Home directory is too broad** | `filesystem.service.ts:474` | [readFile](cci:1://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/filesystem.service.ts:466:2-499:3) allows reading anywhere under `$HOME`, not a dedicated workspace |
| **Write anywhere under home** | `filesystem.service.ts:538-541` | [writeFile](cci:1://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/filesystem.service.ts:521:2-554:3) allows writing anywhere under `$HOME` |
| **No explicit agent loop** | `claude-api.service.ts:269-293` | Tool loop exists but is tightly coupled to Claude API; no standalone orchestration layer |
| **Tool outputs not persisted to files** | `claude-api.service.ts:395-429` | Tool results are returned in-memory, not written to `logs/` or `artifacts/` |
| **UI doesn't show file reads** | [ChatModal.tsx](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/renderer/components/ChatModal.tsx:0:0-0:0) | No display of which files the agent read during a turn |
| **No dry-run mode** | N/A | No preview/approval for file writes before execution |

---

### ⚠️ What Is Missing or Risky

| Risk | Details |
|------|---------|
| **Secrets in config.json** | API keys stored in plaintext at `~/.nucleus-bot/config.json` |
| **No workspace sandbox** | Agent can access entire home directory |
| **No command allowlist enforcement** | `SAFE_COMMANDS` is advisory; unknown commands still execute in some modes |
| **No artifact directory** | No dedicated `artifacts/` for agent-generated outputs |
| **No memory/notes directory** | No `memory/` for persistent agent notes between sessions |
| **No scratch directory** | No `scratch/` for intermediate files |
| **Tool execution not decoupled** | Tool execution happens in same process as reasoning |

---

## 2. Proposed Workspace Layout (Target)

```
~/.nucleus-bot/                    # BASE_PATH (already exists)
├── config.json                    # App configuration (exists)
├── conversations/                 # Renamed from chats/ for clarity
│   └── YYYY/MM/DD/
│       └── slug-uuid.md
├── index/
│   └── chat-index.json            # (exists)
├── logs/
│   ├── bash-executions.log        # (exists)
│   ├── tool-calls.jsonl           # NEW: structured tool call log
│   └── agent-turns.jsonl          # NEW: full turn audit log
├── artifacts/                     # NEW: agent-generated outputs
│   └── YYYY-MM-DD/
│       └── filename.ext
├── memory/                        # NEW: persistent agent notes
│   ├── user-preferences.md
│   └── project-context.md
├── scratch/                       # NEW: temporary working files
│   └── (auto-cleaned)
└── README.md                      # NEW: workspace documentation
```

---

## 3. Findings Table (Ranked by Severity)

| Severity | File Path(s) | Problem | Why It Matters | Exact Fix |
|----------|--------------|---------|----------------|-----------|
| **Critical** | `bash.service.ts:186` | Commands run unsandboxed via `execSync` | Agent can execute arbitrary OS commands | Implement subprocess sandbox with restricted PATH and chroot/jail |
| **Critical** | `bash.service.ts:182-184` | No working directory confinement | Agent can operate anywhere on filesystem | Enforce `cwd` must be within `BASE_PATH` or a configured workspace |
| **Critical** | `filesystem.service.ts:474, 538-541` | Read/write allowed anywhere under `$HOME` | Agent can access sensitive files (`.ssh`, `.aws`, browser profiles) | Restrict to `BASE_PATH` or explicit allowlist |
| **High** | `config.service.ts:102` | API keys stored in plaintext | Keys can be exfiltrated if agent is compromised | Use OS keychain (Electron `safeStorage`) or encrypted storage |
| **High** | `claude-api.service.ts:395-429` | Tool outputs not persisted | No audit trail for what agent did | Write tool results to `logs/tool-calls.jsonl` |
| **High** | N/A | No dry-run mode for file writes | User can't preview destructive changes | Add `preview: true` option to `write_file` tool |
| **Medium** | `claude-api.service.ts:269-293` | Agent loop coupled to Claude API | Can't swap orchestration logic or add middleware | Extract to standalone `AgentOrchestrator` class |
| **Medium** | [ChatModal.tsx](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/renderer/components/ChatModal.tsx:0:0-0:0) | UI doesn't show file reads | User can't see what context agent retrieved | Add `filesRead` array to response and display in UI |
| **Medium** | `constants.ts:47-64` | `SAFE_COMMANDS` includes `cd` | `cd` is useless in subprocess context; misleading | Remove `cd` from safe list |
| **Low** | `constants.ts:14` | Directory named `chats/` | Inconsistent with agent workspace terminology | Rename to `conversations/` |
| **Low** | N/A | No `artifacts/`, `memory/`, `scratch/` directories | Agent has no structured output locations | Create directories in [ensureDirectories()](cci:1://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/config.service.ts:51:2-59:3) |

---

## 4. Minimal Implementation Plan

### Phase 1: Safety Hardening (Critical)

- [ ] **1.1** Create `WorkspaceSandbox` class in `src/services/sandbox.service.ts`
  - Define `WORKSPACE_ROOT = BASE_PATH`
  - Implement `isPathAllowed(path: string): boolean`
  - Implement `resolveSafePath(path: string): string | null`

- [ ] **1.2** Update [bash.service.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/bash.service.ts:0:0-0:0)
  - Enforce `cwd` must be within `WORKSPACE_ROOT`
  - Reject commands with paths outside workspace
  - Add environment variable stripping (remove `HOME`, `PATH` manipulation)

- [ ] **1.3** Update [filesystem.service.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/filesystem.service.ts:0:0-0:0)
  - Replace home directory checks with `WorkspaceSandbox.isPathAllowed()`
  - Restrict [readFile](cci:1://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/filesystem.service.ts:466:2-499:3) and [writeFile](cci:1://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/filesystem.service.ts:521:2-554:3) to workspace

- [ ] **1.4** Migrate API key storage
  - Use Electron `safeStorage.encryptString()` / `decryptString()`
  - Update [config.service.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/config.service.ts:0:0-0:0) to encrypt/decrypt on load/save

### Phase 2: Workspace Structure

- [ ] **2.1** Add new directories to [constants.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/shared/constants.ts:0:0-0:0):
  ```typescript
  export const ARTIFACTS_PATH = path.join(BASE_PATH, 'artifacts');
  export const MEMORY_PATH = path.join(BASE_PATH, 'memory');
  export const SCRATCH_PATH = path.join(BASE_PATH, 'scratch');
  ```

- [ ] **2.2** Update `config.service.ts:ensureDirectories()` to create new paths

- [ ] **2.3** Create `~/.nucleus-bot/README.md` on first run

### Phase 3: Tool Logging & Audit Trail

- [ ] **3.1** Create `ToolLogger` class in `src/services/tool-logger.service.ts`
  - Write JSONL to `logs/tool-calls.jsonl`
  - Fields: `timestamp`, `tool_name`, `input`, `output`, `status`, `duration_ms`

- [ ] **3.2** Update `claude-api.service.ts:executeTools()` to call `ToolLogger.log()`

- [ ] **3.3** Add `logs/agent-turns.jsonl` for full turn audit

### Phase 4: Agent Loop Decoupling

- [ ] **4.1** Create `AgentOrchestrator` class in `src/services/agent-orchestrator.service.ts`
  - Extract tool loop from [claude-api.service.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/claude-api.service.ts:0:0-0:0)
  - Accept any LLM provider as input
  - Return structured `AgentTurnResult`

- [ ] **4.2** Update [llm-provider.service.ts](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/services/llm-provider.service.ts:0:0-0:0) to use `AgentOrchestrator`

### Phase 5: UI Transparency

- [ ] **5.1** Add `filesRead: string[]` to tool call response
- [ ] **5.2** Update [MessageBubble.tsx](cci:7://file:///c:/Users/giost/CascadeProjects/projects/gio-assistant/src/renderer/components/MessageBubble.tsx:0:0-0:0) to display files read
- [ ] **5.3** Add dry-run preview for `write_file` tool
- [ ] **5.4** Show model/provider used per message (already partially done)

---

## 5. Agent Loop Pseudocode

```
FUNCTION agent_loop(user_message, conversation_id, model):
    # 1. Load minimal context from files
    conversation_path = workspace/conversations/{conversation_id}.md
    history = read_file(conversation_path)  # Only last N turns
    
    # 2. Build initial prompt (minimal)
    prompt = build_system_prompt()
    messages = [history..., {role: "user", content: user_message}]
    
    # 3. Agent loop
    tool_calls = []
    max_iterations = 10
    
    FOR iteration IN 1..max_iterations:
        # Call LLM
        response = llm.chat(model, prompt, messages, tools)
        
        IF response.stop_reason == "end_turn":
            BREAK
        
        IF response.stop_reason == "tool_use":
            FOR tool_request IN response.tool_uses:
                # Validate tool is allowed
                IF NOT is_tool_allowed(tool_request.name):
                    result = {error: "Tool not allowed"}
                    CONTINUE
                
                # Check if confirmation needed
                IF requires_confirmation(tool_request):
                    approved = await request_user_confirmation(tool_request)
                    IF NOT approved:
                        result = {error: "User rejected"}
                        log_tool_call(tool_request, result, "rejected")
                        CONTINUE
                
                # Execute in sandbox
                result = execute_tool_sandboxed(tool_request)
                
                # Log to files
                log_tool_call(tool_request, result, "completed")
                write_to_file(logs/tool-calls.jsonl, {
                    timestamp: now(),
                    tool: tool_request.name,
                    input: tool_request.input,
                    output: result,
                    status: "completed"
                })
                
                tool_calls.append({...tool_request, output: result})
            
            # Add tool results to messages
            messages.append({role: "assistant", content: response.content})
            messages.append({role: "user", content: tool_results})
    
    # 4. Extract final response
    final_text = extract_text_blocks(response.content)
    
    # 5. Persist to conversation file
    append_to_file(conversation_path, {
        user: user_message,
        assistant: final_text,
        tool_calls: tool_calls
    })
    
    # 6. Log full turn
    write_to_file(logs/agent-turns.jsonl, {
        timestamp: now(),
        conversation_id: conversation_id,
        user_message: user_message,
        assistant_response: final_text,
        tool_calls: tool_calls,
        model: model.id,
        iterations: iteration
    })
    
    RETURN {
        response: final_text,
        tool_calls: tool_calls,
        files_read: collect_files_read(tool_calls),
        files_written: collect_files_written(tool_calls)
    }

FUNCTION execute_tool_sandboxed(tool_request):
    SWITCH tool_request.name:
        CASE "bash":
            command = tool_request.input.command
            cwd = tool_request.input.working_directory OR WORKSPACE_ROOT
            
            # Enforce workspace confinement
            IF NOT is_path_in_workspace(cwd):
                RETURN {error: "Working directory outside workspace"}
            
            # Validate command
            validation = validate_command(command)
            IF NOT validation.valid:
                RETURN {error: validation.reason}
            
            # Execute with restricted environment
            result = exec_sync(command, {
                cwd: cwd,
                env: {PATH: "/usr/bin:/bin", HOME: WORKSPACE_ROOT},
                timeout: 30000,
                maxBuffer: 1MB
            })
            RETURN result.stdout
        
        CASE "read_file":
            path = resolve_safe_path(tool_request.input.path)
            IF path == NULL:
                RETURN {error: "Path outside workspace"}
            RETURN read_file(path)
        
        CASE "write_file":
            path = resolve_safe_path(tool_request.input.path)
            IF path == NULL:
                RETURN {error: "Path outside workspace"}
            write_file(path, tool_request.input.content)
            RETURN {success: true, path: path}
        
        CASE "search_chat_history":
            # Already confined to CHATS_PATH
            RETURN search_conversations(tool_request.input.query)
        
        DEFAULT:
            RETURN {error: "Unknown tool"}
```

---

## Summary

The codebase has a **solid foundation** for a filesystem+bash agent architecture:
- Conversations stored as files ✅
- Bash tool with command classification ✅
- User confirmation for risky commands ✅
- Multi-provider LLM support ✅

**Critical gaps** that must be addressed:
1. **No sandbox** - commands run with full user privileges
2. **No workspace confinement** - agent can access entire home directory
3. **Plaintext API keys** - security risk
4. **No tool audit log** - can't see what agent did

The proposed changes are **minimal and modular** - they don't require rewriting the app, just adding a `WorkspaceSandbox` layer and structured logging.