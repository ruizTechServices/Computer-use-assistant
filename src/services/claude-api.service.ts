// =============================================================================
// CLAUDE API SERVICE - nucleus-bot
// Handles communication with Claude API including tool use
// =============================================================================

import Anthropic from '@anthropic-ai/sdk';
import * as path from 'path';
import * as os from 'os';
import { shell } from 'electron';
import { 
  Message, 
  ToolCall, 
  ToolDefinition,
  ContentBlock,
  Conversation 
} from '../shared/types';
import { CLAUDE_MODEL, MAX_TOKENS, CHATS_PATH } from '../shared/constants';
import { configService } from './config.service';
import { filesystemService } from './filesystem.service';
import { bashService } from './bash.service';
import { screenCaptureService, ScreenCaptureTarget } from './screen-capture.service';

// Types for Anthropic SDK
interface MessageParam {
  role: 'user' | 'assistant';
  content: string | ContentBlock[];
}

interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
}

class ClaudeAPIService {
  private client: Anthropic | null = null;
  private tools: ToolDefinition[];
  private pendingToolConfirmations: Map<string, {
    resolve: (approved: boolean) => void;
    toolCall: ToolCall;
  }> = new Map();

  // Event emitter for tool confirmations
  public onToolConfirmationNeeded?: (toolCall: ToolCall, conversationId: string) => void;

  constructor() {
    this.tools = this.defineTools();
  }

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------

  private ensureClient(): Anthropic {
    if (!this.client) {
      const apiKey = configService.getApiKey();
      if (!apiKey) {
        throw new Error('API key not configured');
      }
      this.client = new Anthropic({ apiKey });
    }
    return this.client;
  }

  reinitializeClient(): void {
    this.client = null;
  }

  // Reduce oversized tool outputs before sending back to the model
  private sanitizeToolResult(raw: string, maxLength: number = 4000): string {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.base64 === 'string') {
          parsed.base64 = `[omitted base64, length=${parsed.base64.length}]`;
        }
        const stringified = JSON.stringify(parsed);
        if (stringified.length > maxLength) {
          return stringified.slice(0, maxLength) + '...[truncated]';
        }
        return stringified;
      }
    } catch {
      // fall through
    }

    if (raw.length > maxLength) {
      return raw.slice(0, maxLength) + '...[truncated]';
    }
    return raw;
  }

  // ---------------------------------------------------------------------------
  // Tool Definitions
  // ---------------------------------------------------------------------------

  private defineTools(): ToolDefinition[] {
    return [
      {
        name: 'bash',
        description: `Execute bash commands on the user's system. Use for:
- Opening applications: open -a "AppName" (macOS) or xdg-open (Linux)
- File operations: ls, cat, grep, find, head, tail
- System info: pwd, whoami, date, df, du
- Searching chat history: grep -r "keyword" ${CHATS_PATH}
- Process info: ps aux | grep name

Be concise. Execute actions rather than just describing them.
Some commands may require user confirmation based on security settings.`,
        input_schema: {
          type: 'object',
          properties: {
            command: { 
              type: 'string', 
              description: 'The bash command to execute' 
            },
            working_directory: { 
              type: 'string', 
              description: 'Optional working directory for the command' 
            },
          },
          required: ['command'],
        },
      },
      {
        name: 'read_file',
        description: 'Read the contents of a file. Can read any file within the user\'s home directory.',
        input_schema: {
          type: 'object',
          properties: {
            path: { 
              type: 'string', 
              description: 'Absolute or relative path to the file' 
            },
          },
          required: ['path'],
        },
      },
      {
        name: 'search_chat_history',
        description: `Search through past conversations stored in ${CHATS_PATH}. 
Uses grep-like patterns to find relevant discussions.
Returns matching snippets with context.`,
        input_schema: {
          type: 'object',
          properties: {
            query: { 
              type: 'string', 
              description: 'Search term or pattern' 
            },
            date_range: { 
              type: 'string', 
              description: 'Optional: "today", "week", "month", or "YYYY-MM" format',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'list_recent_chats',
        description: 'List recent conversations with their titles and dates.',
        input_schema: {
          type: 'object',
          properties: {
            limit: { 
              type: 'number', 
              description: 'Number of conversations to return (default: 10)' 
            },
          },
        },
      },
      {
        name: 'write_file',
        description: `Create or overwrite a file inside the user's home directory.
- Handles special characters, quotes, and newlines safely
- Default location is Desktop if no full path provided
- Rejects paths outside the user's home directory`,
        input_schema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'File path. Absolute under home (C:\\Users\\...); relative defaults to Desktop; "~" expands to home'
            },
            content: {
              type: 'string',
              description: 'The content to write to the file'
            },
            open_after_create: {
              type: 'boolean',
              description: 'Optional: open the file after creation (use only when user explicitly asked)'
            }
          },
          required: ['path', 'content']
        }
      },
      {
        name: 'capture_screen',
        description: `Capture a screenshot of the desktop or specific window. Returns base64 PNG for vision analysis. Requires user approval on first use.`,
        input_schema: {
          type: 'object',
          properties: {
            target: {
              type: 'string',
              description: "Screenshot target: 'desktop', 'active_window', or substring of a window title",
              default: 'desktop',
            },
            save_to_file: {
              type: 'boolean',
              description: 'Save the screenshot to the temp directory and return the path',
              default: false,
            },
            blur_sensitive: {
              type: 'boolean',
              description: 'Pixelate the screenshot to reduce sensitive details',
              default: false,
            },
          },
        },
      },
    ];
  }

  // ---------------------------------------------------------------------------
  // Message Handling
  // ---------------------------------------------------------------------------

  async sendMessage(
    userMessage: string, 
    conversationId: string
  ): Promise<{ 
    response: string; 
    toolCalls: ToolCall[];
    conversationId: string;
  }> {
    const client = this.ensureClient();
    
    // Load conversation history
    const conversation = await filesystemService.loadConversation(conversationId);
    
    // Build messages array
    const messages: MessageParam[] = conversation 
      ? conversation.messages.map(m => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }))
      : [];
    
    messages.push({ role: 'user', content: userMessage });

    // Trim history to stay within model context limits
    const trimmedMessages = this.trimMessagesForContext(messages);

    // System prompt
    const systemPrompt = this.buildSystemPrompt();

    // Initial API call
    let response = await client.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      tools: this.tools as Anthropic.Tool[],
      messages: trimmedMessages as Anthropic.MessageParam[],
    });

    const allToolCalls: ToolCall[] = [];

    // Tool use loop
    while (response.stop_reason === 'tool_use') {
      const toolResults = await this.executeTools(response.content, conversationId);
      allToolCalls.push(...toolResults.toolCalls);
      
      // Add assistant's tool use to messages
      trimmedMessages.push({ 
        role: 'assistant', 
        content: response.content as unknown as ContentBlock[]
      });
      
      // Add tool results
      trimmedMessages.push({ 
        role: 'user', 
        content: toolResults.results as unknown as ContentBlock[]
      });

      // Continue conversation
      response = await client.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        tools: this.tools as Anthropic.Tool[],
        messages: this.trimMessagesForContext(trimmedMessages) as Anthropic.MessageParam[],
      });
    }

    // Extract final text response
    const finalResponse = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map(block => block.text)
      .join('\n');

    // Save to filesystem
    await filesystemService.appendToConversation(conversationId, {
      user: userMessage,
      assistant: finalResponse,
      toolCalls: allToolCalls,
    });

    return {
      response: finalResponse,
      toolCalls: allToolCalls,
      conversationId,
    };
  }

  // ---------------------------------------------------------------------------
  // System Prompt
  // ---------------------------------------------------------------------------

  private buildSystemPrompt(): string {
    const securityMode = configService.getSecurityMode();
    const chatsPath = CHATS_PATH;
    const homeDir = os.homedir();
    const desktopPath = path.join(homeDir, 'Desktop');
    
    return `You are Nucleus Bot, a desktop assistant running on the user's Windows PC. You have direct access to the filesystem and can execute commands.

## Available Tools

1. **write_file** - CREATE FILES (USE THIS FOR ALL FILE CREATION)
   - Writes safely via Node.js (no shell escaping issues)
   - Only writes under the user's home directory
   - Defaults to Desktop for relative paths
   - Set open_after_create: true only if the user asked to open the file

2. **bash** - Execute system commands (PowerShell on Windows)
   - Open applications: \`start notepad\`, \`start chrome\`
   - System commands: dir, cd, mkdir
   - DO NOT use for writing file content (use write_file instead)
   - Security mode: "${securityMode}"

3. **read_file** - Read file contents from the filesystem

4. **search_chat_history** - Search past conversations
   - Chat history: ${chatsPath}
   - Structure: ${chatsPath}/YYYY/MM/DD/slug-uuid.md

5. **list_recent_chats** - Get recent conversation list

6. **capture_screen** - Screenshot desktop or a window
   - Targets: desktop | active_window | window title substring
   - Returns base64 PNG; set save_to_file: true to keep a temp file path
   - blur_sensitive: true to pixelate sensitive details
   - First use requires user approval

## CRITICAL FILE CREATION RULES

1. **USE write_file TOOL** for ALL file creation
   - NEVER use bash/PowerShell to write file content
   - Only write within the user's home directory
   - Default to Desktop if no full path provided

2. **UNIQUE FILENAMES**
   - Use topic + timestamp: "ai-facts-\${Date.now()}.md"
   - NEVER use temp.md, test.md, or generic names

3. **UPDATE vs CREATE**
   - "Create/write/make" = NEW file via write_file
   - "Update/edit" = read_file first, then write_file with changes

## File Creation Example

User: "Write 3 facts about AI to a file"
Assistant: uses write_file with a unique Desktop filename

## Behavior Guidelines

- Be concise and action-oriented
- EXECUTE tasks, don't just describe them
- Every file creation request = unique new file
- Assume each request is NEW unless explicitly told to continue/update
- Screen capture: request only when needed; first use requires consent

## Current Context
- Date: ${new Date().toISOString()}
- Desktop: ${desktopPath}
- Chat history: ${chatsPath}
- Security mode: ${securityMode}
- Platform: Windows`;
  }

  // ---------------------------------------------------------------------------
  // Tool Execution
  // ---------------------------------------------------------------------------

  private async executeTools(
    content: Anthropic.ContentBlock[],
    conversationId: string
  ): Promise<{ 
    results: ToolResultBlock[]; 
    toolCalls: ToolCall[];
  }> {
    const results: ToolResultBlock[] = [];
    const toolCalls: ToolCall[] = [];

    for (const block of content) {
      if (block.type === 'tool_use') {
        const toolCall: ToolCall = {
          id: block.id,
          name: block.name,
          input: block.input as Record<string, unknown>,
          output: '',
          status: 'pending',
          requiresConfirmation: false,
        };

        const result = await this.executeSingleTool(block, conversationId, toolCall);
        toolCall.output = result;
        toolCall.status = 'completed';
        toolCalls.push(toolCall);

        results.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: this.sanitizeToolResult(result),
        });
      }
    }

    return { results, toolCalls };
  }

  private async executeSingleTool(
    toolBlock: Anthropic.ToolUseBlock,
    conversationId: string,
    toolCall: ToolCall
  ): Promise<string> {
    const input = toolBlock.input as Record<string, unknown>;

    switch (toolBlock.name) {
      case 'bash': {
        const command = input.command as string;
        const cwd = input.working_directory as string | undefined;

        const validation = bashService.validateCommand(command);
        if (!validation.valid) {
          toolCall.status = 'rejected';
          return `Error: ${validation.reason || 'Command blocked by security policy'}`;
        }

        if (validation.requiresConfirmation) {
          toolCall.requiresConfirmation = true;
          toolCall.status = 'pending';

          // Request confirmation from user
          const approved = await this.requestToolConfirmation(toolCall, conversationId);

          if (!approved) {
            toolCall.status = 'rejected';
            return 'Command execution was cancelled by user.';
          }

          toolCall.status = 'approved';
        }

        const result = await bashService.execute(command, cwd, true);
        return result.success ? result.output : `Error: ${result.error}`;
      }

      case 'read_file': {
        const filePath = input.path as string;
        return await filesystemService.readFile(filePath);
      }

      case 'search_chat_history': {
        const query = input.query as string;
        const dateRange = input.date_range as string | undefined;
        return await filesystemService.searchConversations(query, dateRange);
      }

      case 'list_recent_chats': {
        const limit = (input.limit as number) || 10;
        const chats = await filesystemService.listConversations(limit);
        return JSON.stringify(chats, null, 2);
      }

      case 'write_file': {
        const filePath = input.path as string;
        const content = input.content as string;
        const openAfterCreate = input.open_after_create as boolean | undefined;

        const result = await filesystemService.writeFile(filePath, content);
        let message = result.message;

        if (result.ok && result.path) {
          const shouldOpen = openAfterCreate ?? configService.getConfig().autoOpenCreatedFiles;
          if (shouldOpen) {
            const openError = await shell.openPath(result.path);
            if (openError) {
              message += `\nAuto-open failed: ${openError}`;
            } else {
              message += '\nFile opened in default application.';
            }
          }
        }

        return message;
      }

      case 'capture_screen': {
        const config = configService.getConfig();
        const target = ((input.target as string | undefined) || 'desktop') as ScreenCaptureTarget;
        const saveToFile = (input.save_to_file as boolean | undefined) ?? config.screenCaptureSaveToFileDefault;
        const blurSensitive = (input.blur_sensitive as boolean | undefined) ?? config.screenCaptureBlurDefault;

        if (!config.allowScreenCapture) {
          toolCall.requiresConfirmation = true;
          toolCall.status = 'pending';
          const approved = await this.requestToolConfirmation(toolCall, conversationId);
          if (!approved) {
            toolCall.status = 'rejected';
            return 'Screen capture was cancelled by user.';
          }
          toolCall.status = 'approved';
          await configService.saveConfig({
            allowScreenCapture: true,
            screenCaptureConsentAt: new Date().toISOString(),
          });
        }

        const capture = await screenCaptureService.capture({
          target,
          saveToFile,
          blurSensitive,
        });

        if (!capture.success || !capture.base64) {
          toolCall.status = 'error';
          return `Screen capture failed: ${capture.error || 'Unknown error'}`;
        }

        toolCall.status = 'completed';
        return JSON.stringify({
          target: capture.target,
          width: capture.width,
          height: capture.height,
          blurred: blurSensitive,
          saved_path: capture.path,
          base64: `[omitted base64, length=${capture.base64.length}]`,
          note: capture.message,
        });
      }

      default:
        return `Unknown tool: ${toolBlock.name}`;
    }
  }

  // ---------------------------------------------------------------------------
  // Tool Confirmation
  // ---------------------------------------------------------------------------

  private async requestToolConfirmation(
    toolCall: ToolCall, 
    conversationId: string
  ): Promise<boolean> {
    return new Promise((resolve) => {
      // Store the pending confirmation
      this.pendingToolConfirmations.set(toolCall.id, { resolve, toolCall });
      
      // Emit event for UI to handle
      if (this.onToolConfirmationNeeded) {
        this.onToolConfirmationNeeded(toolCall, conversationId);
      } else {
        // No handler registered, auto-reject
        console.warn('No tool confirmation handler registered, rejecting');
        resolve(false);
      }

      // Timeout after 60 seconds
      setTimeout(() => {
        if (this.pendingToolConfirmations.has(toolCall.id)) {
          this.pendingToolConfirmations.delete(toolCall.id);
          resolve(false);
        }
      }, 60000);
    });
  }

  // Called from IPC when user responds to confirmation dialog
  handleToolConfirmationResponse(toolCallId: string, approved: boolean): void {
    const pending = this.pendingToolConfirmations.get(toolCallId);
    if (pending) {
      pending.resolve(approved);
      this.pendingToolConfirmations.delete(toolCallId);
    }
  }

  // ---------------------------------------------------------------------------
  // Context Management
  // ---------------------------------------------------------------------------

  private messageHasToolResult(msg: MessageParam): boolean {
    if (typeof msg.content === 'string') return false;
    return (msg.content as ContentBlock[]).some(block => block.type === 'tool_result');
  }

  private messageHasToolUse(msg: MessageParam): boolean {
    if (typeof msg.content === 'string') return false;
    return (msg.content as ContentBlock[]).some(block => block.type === 'tool_use');
  }

  // Roughly limit prompt to a safe token budget to avoid API max-context errors
  private trimMessagesForContext(
    messages: MessageParam[],
    maxEstimatedTokens: number = 60000,
    maxMessages: number = 50
  ): MessageParam[] {
    // Keep the newest messages first, always retaining the most recent user turn
    const kept: MessageParam[] = [];
    let tokens = 0;
    let count = 0;
    let mustIncludePrevToolUse = false;

    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      const contentStr = typeof msg.content === 'string'
        ? msg.content
        : JSON.stringify(msg.content);
      const estimated = Math.max(1, Math.ceil(contentStr.length / 4));

      const hasToolResult = this.messageHasToolResult(msg);
      const hasToolUse = this.messageHasToolUse(msg);

      // Force-keep the assistant tool_use immediately before a tool_result
      const forceInclude = mustIncludePrevToolUse || hasToolResult;

      if (!forceInclude && kept.length > 0 && (tokens + estimated > maxEstimatedTokens || count >= maxMessages)) {
        break;
      }

      kept.push(msg);
      tokens += estimated;
      count += 1;

      // If this message contained tool_result, ensure the previous message (the tool_use) is kept
      if (hasToolResult) {
        mustIncludePrevToolUse = true;
      } else if (mustIncludePrevToolUse && hasToolUse) {
        mustIncludePrevToolUse = false;
      } else {
        mustIncludePrevToolUse = false;
      }
    }

    return kept.reverse();
  }
}

// Export singleton instance
export const claudeAPIService = new ClaudeAPIService();
