# Nucleus Bot

A desktop AI assistant powered by Claude with filesystem-based chat history and agentic capabilities.

![Nucleus Bot](./docs/screenshot.png)

## Features

- **🤖 Claude-Powered AI** - Uses Claude API for intelligent conversations
- **📁 Filesystem-Based History** - Chat history stored as searchable markdown files
- **⚡ Agentic Capabilities** - Can execute bash commands, search files, open apps
- **🔒 Hybrid Security** - Configurable security modes (autonomous, balanced, strict)
- **🌐 Browser Viewer** - View conversations in a beautifully rendered HTML format
- **⌨️ Global Hotkey** - Quick access with Cmd+Shift+Space (or Ctrl+Shift+Space)
- **💳 Monetization Ready** - BYOK or subscription options

## Installation

### Prerequisites

- Node.js 18+ 
- npm or yarn
- Anthropic API key (get one at [console.anthropic.com](https://console.anthropic.com))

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

## Usage

### First Run

1. Launch the app
2. Choose "Use Your API Key" or "Subscribe"
3. Enter your Anthropic API key
4. Start chatting!

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd/Ctrl + Shift + Space` | Toggle assistant window |
| `Enter` | Send message |
| `Escape` | Hide window |

### Security Modes

Configure in Settings:

- **🚀 Autonomous** - Execute all commands without asking (logged)
- **⚖️ Balanced** - Confirm risky commands (open, curl, etc.)
- **🔒 Strict** - Confirm every command before execution

### Chat History

Conversations are stored at `~/.nucleus-bot/chats/` in hierarchical structure:

```
~/.nucleus-bot/
├── config.json
├── chats/
│   └── 2025/
│       └── 01/
│           └── 12/
│               └── open-terminal-a1b2c3.md
├── index/
│   └── chat-index.json
└── logs/
    └── bash-executions.log
```

### Available Tools

The assistant can:

1. **Execute bash commands** - `ls`, `cat`, `grep`, `find`, `open`, etc.
2. **Read files** - Any file within your home directory
3. **Search chat history** - Find past conversations by keyword
4. **List recent chats** - See your conversation history

### Example Commands

```
"Open Terminal"
"Search my chat history for 'project ideas'"
"What files are in my Downloads folder?"
"Read my .bashrc file"
"What did we talk about yesterday?"
```

## Configuration

Configuration is stored at `~/.nucleus-bot/config.json`:

```json
{
  "apiKey": "sk-ant-...",
  "subscriptionActive": false,
  "subscriptionTier": null,
  "securityMode": "confirm-risky",
  "allowBlockedCommandsWithConfirmation": false,
  "theme": "dark",
  "globalHotkey": "CommandOrControl+Shift+Space",
  "startOnBoot": false,
  "showInDock": false
}
```

## Development

### Project Structure

```
src/
├── main/           # Electron main process
│   ├── index.ts    # Entry point
│   ├── preload.ts  # IPC bridge
│   └── tray.ts     # System tray
├── renderer/       # React UI
│   ├── components/ # React components
│   ├── hooks/      # Custom hooks
│   └── styles/     # CSS styles
├── services/       # Business logic
│   ├── claude-api.service.ts
│   ├── filesystem.service.ts
│   ├── bash.service.ts
│   ├── config.service.ts
│   └── local-server.service.ts
└── shared/         # Shared types & constants
    ├── types.ts
    └── constants.ts
```

### Adding New Tools

1. Add tool definition in `claude-api.service.ts`:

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

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
```

## Monetization (Future)

The app includes placeholder infrastructure for subscription monetization:

1. **Stripe Integration** - Payment processing
2. **API Proxy** - Managed API key for subscribers
3. **Usage Tracking** - Message limits per tier

To implement:

1. Set up Stripe account
2. Create subscription products
3. Implement webhook handlers
4. Deploy API proxy server

## Troubleshooting

### App won't start

- Check that Node.js 18+ is installed
- Delete `node_modules` and reinstall
- Check console for errors

### API key not working

- Ensure key starts with `sk-ant-`
- Check key permissions at console.anthropic.com
- Verify billing is set up

### Commands not executing

- Check security mode in Settings
- Review bash execution logs at `~/.nucleus-bot/logs/`
- Ensure commands are in the allowed list

## License

MIT License - see [LICENSE](./LICENSE)

## Credits

Built by [Luis Giovanni Ruiz](https://ruiztechservices.com) at ruizTechServices LLC.

Powered by [Claude](https://anthropic.com) from Anthropic.

---

**Mantra**: You do not need more time, you need more effort. Keep going.
