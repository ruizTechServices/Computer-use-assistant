# Nucleus Bot

A desktop AI assistant that routes LLM traffic through a secure backend while keeping local actions sandboxed in a workspace.

## Features

- Backend-proxy LLM support (Claude/OpenAI) via Nucleus API
- Filesystem-based history (searchable markdown)
- Agentic capabilities (commands, file I/O, screenshots)
- Security guardrails (workspace sandbox + confirmations)
- Browser viewer for conversations
- Global hotkey (Ctrl/Cmd+Shift+Space)
- System tray support
- Screen capture with optional blur

## Installation

### Prerequisites

- Node.js 18+
- npm
- Nucleus account (Google or email) for credits/subscription

### Setup

```bash
# Clone the repository
git clone https://github.com/ruiztechservices/nucleus-bot.git
cd nucleus-bot

# Install dependencies
npm install

# Start in development mode
npm start
```

### Build for Production

```bash
# Build for your platform
npm run make

# Output will be in ./out/make/
```

Supported platforms:
- **Windows** - Squirrel installer (.exe)
- **macOS** - DMG and ZIP
- **Linux** - DEB and RPM packages

## Code Signing & Updates

- **Windows (Authenticode):** set `WINDOWS_CERTIFICATE_FILE` and `WINDOWS_CERTIFICATE_PASSWORD` (PFX)
- **macOS Notarization:** set `APPLE_CODESIGN_IDENTITY`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`
- **Publishing:** set `GITHUB_OWNER` and `GITHUB_REPO` to publish releases via Electron Forge
- **Auto-updates:** packaged builds check for updates and show an in-app banner

## Usage

### First Run

1. Launch the app
2. Sign in with Google or email
3. Start chatting!

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + Shift + Space` | Toggle assistant window |
| `Enter` | Send message |
| `Escape` | Hide window |

### Security Modes

Configure in Settings:

| Mode | Behavior |
|------|----------|
| Autonomous | Execute all commands without asking (logged) |
| Balanced | Confirm risky commands (open, curl, file ops) |
| Strict | Confirm every command before execution |

### Chat History

Conversations are stored at `~/.nucleus-bot/` in hierarchical structure:

```
~/.nucleus-bot/
|-- README.md
|-- config.json           # App configuration (encrypted at rest)
|-- chats/
|   |-- YYYY/
|       |-- MM/
|           |-- DD/
|               |-- conversation-title-uuid.md
|-- index/
|   |-- chat-index.json   # Searchable index
|-- logs/
|   |-- bash-executions.log
|   |-- tool-calls.jsonl
|   `-- agent-turns.jsonl
|-- artifacts/
|-- memory/
`-- scratch/
```

### Available Tools

The assistant can:

1. **Execute commands** - Bash (macOS/Linux) or PowerShell (Windows)
2. **Read files** - Files within the workspace (~/.nucleus-bot)
3. **Write files** - Create/overwrite files in workspace scratch
4. **Search chat history** - Find past conversations by keyword
5. **List recent chats** - See your conversation history
6. **Capture screen** - Screenshot desktop or specific windows

### Supported Models

Models are routed through the Nucleus API.

**Claude (Anthropic)**
- Claude Opus 4.5
- Claude Sonnet 4 (default)
- Claude 3.5 Sonnet
- Claude 3.5 Haiku

**OpenAI**
- GPT-4o
- GPT-4o Mini
- GPT-4 Turbo
- GPT-4
- GPT-3.5 Turbo

### Example Commands

```
"Open Notepad"
"Search my chat history for 'project ideas'"
"What files are in my workspace scratch folder?"
"Read the workspace README"
"Write a summary to a file in my workspace"
"Take a screenshot of my desktop"
```

## Configuration

Configuration is stored at `~/.nucleus-bot/config.json`:

```json
{
  "subscriptionActive": false,
  "subscriptionTier": null,
  "securityMode": "confirm-risky",
  "allowBlockedCommandsWithConfirmation": false,
  "theme": "system",
  "globalHotkey": "CommandOrControl+Shift+Space",
  "startOnBoot": false,
  "showInDock": false,
  "autoOpenCreatedFiles": false,
  "allowScreenCapture": false,
  "screenCaptureBlurDefault": false,
  "screenCaptureSaveToFileDefault": false,
  "authMode": "credits"
}
```

Sensitive values are encrypted at rest using the OS key store (safeStorage).

## Development

### Project Structure

```
src/
|-- main/               # Electron main process
|   |-- index.ts        # Entry point, window management, IPC
|   |-- preload.ts      # IPC bridge (contextBridge)
|   `-- tray.ts         # System tray
|-- renderer/           # React UI
|   |-- components/
|   |   |-- ChatModal.tsx       # Main chat interface
|   |   |-- MessageBubble.tsx   # Message display
|   |   |-- ModelSelector.tsx   # LLM model picker
|   |   |-- SettingsView.tsx    # Settings panel
|   |   |-- SetupView.tsx       # Initial setup wizard
|   |   `-- TypingIndicator.tsx # Loading animation
|   |-- hooks/          # Custom React hooks
|   |-- styles/         # CSS styles
|   |-- App.tsx         # Root component
|   `-- index.tsx       # Renderer entry
|-- services/           # Business logic
|   |-- agent-orchestrator.service.ts # Provider-agnostic tool loop
|   |-- claude-api.service.ts     # Claude API integration
|   |-- openai.service.ts         # OpenAI API integration
|   |-- ollama.service.ts         # Ollama local LLM (optional)
|   |-- llm-provider.service.ts   # Unified LLM router (proxied)
|   |-- filesystem.service.ts     # Chat storage & indexing
|   |-- bash.service.ts           # Command execution
|   |-- sandbox.service.ts        # Workspace path restrictions
|   |-- tool-logger.service.ts    # Tool/turn audit logging
|   |-- config.service.ts         # Configuration management
|   |-- local-server.service.ts   # HTML viewer server
|   `-- screen-capture.service.ts # Screenshot functionality
`-- shared/             # Shared types & constants
    |-- types.ts        # TypeScript interfaces
    `-- constants.ts    # App constants, security rules
```

### Adding New Tools

1. Add tool definition in the service file (e.g., `claude-api.service.ts`):

```typescript
{
  name: 'my_tool',
  description: 'What this tool does',
  input_schema: {
    type: 'object',
    properties: {
      param: { type: 'string', description: 'Parameter description' }
    },
    required: ['param']
  }
}
```

2. Implement tool execution in `executeSingleTool()`:

```typescript
case 'my_tool': {
  // Your implementation
  return result;
}
```

3. Add the same tool to `ollama.service.ts` and `openai.service.ts` for multi-provider support.

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
```

### Tech Stack

- **Electron** 39.x with Electron Forge
- **React** 18.x
- **TypeScript** 5.x
- **Webpack** (via Electron Forge plugin)
- **Vitest** for testing

## Security

All file reads and writes are restricted to the Nucleus workspace (`~/.nucleus-bot`).

### Command Classification

Commands are classified into three categories:

- **Safe** - Always allowed: `ls`, `cat`, `dir`, `type`, `pwd`, `whoami`, etc.
- **Moderate Risk** - Require confirmation in balanced mode: `open`, `curl`, `cp`, `mv`, `git`, `npm`, etc.
- **Blocked** - Never allowed: `sudo`, `rm -rf /`, `format`, `shutdown`, etc.

### Blocked Patterns

Dangerous patterns are blocked regardless of command:
- Root path deletions (`rm -rf /`)
- Device redirects (`> /dev/`)
- Piping to shell (`| sh`, `| bash`)
- Command substitution in untrusted contexts

## Troubleshooting

### App won't start

- Check that Node.js 18+ is installed
- Delete `node_modules` and reinstall: `rm -rf node_modules && npm install`
- Check console for errors

### Commands not executing

- Check security mode in Settings
- Review bash execution logs at `~/.nucleus-bot/logs/`
- Ensure commands are not in the blocked list

## License

MIT License - see [LICENSE](./LICENSE)

## Credits

Built by [Luis Giovanni Ruiz](https://ruiztechservices.com) at ruizTechServices LLC.

Powered by:
- [Claude](https://anthropic.com) from Anthropic
- [OpenAI](https://openai.com)

---

**Mantra**: You do not need more time, you need more effort. Keep going.
