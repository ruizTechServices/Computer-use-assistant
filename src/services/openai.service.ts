// =============================================================================
// OPENAI SERVICE - nucleus-bot
// Handles communication with OpenAI API for LLM inference
// =============================================================================

import OpenAI from 'openai';
import { shell } from 'electron';
import * as path from 'path';
import * as os from 'os';
import {
  ModelInfo,
  ToolCall,
  ToolDefinition,
} from '../shared/types';
import {
  OPENAI_REQUEST_TIMEOUT,
  OPENAI_MODELS,
  CHATS_PATH,
} from '../shared/constants';
import { configService } from './config.service';
import { filesystemService } from './filesystem.service';
import { bashService } from './bash.service';
import { screenCaptureService, ScreenCaptureTarget } from './screen-capture.service';

// -----------------------------------------------------------------------------
// Types for OpenAI API
// -----------------------------------------------------------------------------

interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenAI.Chat.Completions.ChatCompletionMessageToolCall[];
  tool_call_id?: string;
}

interface OpenAITool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, {
        type: string;
        description?: string;
        default?: unknown;
        enum?: string[];
      }>;
      required?: string[];
    };
  };
}

// -----------------------------------------------------------------------------
// OpenAI Service Class
// -----------------------------------------------------------------------------

class OpenAIService {
  private client: OpenAI | null = null;
  private tools: ToolDefinition[];
  private pendingToolConfirmations: Map<string, {
    resolve: (approved: boolean) => void;
    toolCall: ToolCall;
  }> = new Map();

  public onToolConfirmationNeeded?: (toolCall: ToolCall, conversationId: string) => void;

  constructor() {
    this.tools = this.defineTools();
  }

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------

  private ensureClient(): OpenAI {
    if (!this.client) {
      const apiKey = configService.getOpenAIApiKey();
      if (!apiKey) {
        throw new Error('OpenAI API key not configured');
      }
      this.client = new OpenAI({ apiKey, timeout: OPENAI_REQUEST_TIMEOUT });
    }
    return this.client;
  }

  reinitializeClient(): void {
    this.client = null;
  }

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
  // Model Management
  // ---------------------------------------------------------------------------

  getModels(): ModelInfo[] {
    // OpenAI models are static (unlike Ollama which discovers locally)
    // Only return models if API key is configured
    const apiKey = configService.getOpenAIApiKey();
    if (!apiKey) {
      return [];
    }
    return OPENAI_MODELS;
  }

  isConfigured(): boolean {
    return !!configService.getOpenAIApiKey();
  }

  // ---------------------------------------------------------------------------
  // Tool Definitions (same as Claude/Ollama)
  // ---------------------------------------------------------------------------

  private defineTools(): ToolDefinition[] {
    return [
      {
        name: 'bash',
        description: `Execute bash commands on the user's system. Use for:
- Opening applications: start notepad (Windows), open -a "AppName" (macOS)
- File operations: ls, cat, grep, find, head, tail, dir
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
        description: 'Read the contents of a file within the Nucleus workspace (~/.nucleus-bot).',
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
        description: `Create or overwrite a file inside the Nucleus workspace (~/.nucleus-bot).
- Handles special characters, quotes, and newlines safely
- Default location is workspace scratch if no full path provided
- Rejects paths outside the workspace`,
        input_schema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'File path. Absolute under workspace; relative defaults to workspace scratch; "~" expands to home'
            },
            content: {
              type: 'string',
              description: 'The content to write to the file'
            },
            open_after_create: {
              type: 'boolean',
              description: 'Optional: open the file after creation (use only when user explicitly asked)'
            },
            preview: {
              type: 'boolean',
              description: 'Preview the write without creating or overwriting the file',
              default: false,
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

  private convertToolsToOpenAIFormat(): OpenAITool[] {
    return this.tools.map(tool => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema,
      },
    }));
  }

  // ---------------------------------------------------------------------------
  // Message Handling
  // ---------------------------------------------------------------------------

  async sendMessage(
    userMessage: string,
    conversationId: string,
    modelId: string
  ): Promise<{
    response: string;
    toolCalls: ToolCall[];
    conversationId: string;
  }> {
    const client = this.ensureClient();

    // Load conversation history
    const conversation = await filesystemService.loadConversation(conversationId);

    // Build messages array
    let messages: OpenAIChatMessage[] = [];

    // Add system prompt
    messages.push({
      role: 'system',
      content: this.buildSystemPrompt(),
    });

    // Add conversation history
    if (conversation) {
      for (const m of conversation.messages) {
        messages.push({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        });
      }
    }

    // Add new user message
    messages.push({ role: 'user', content: userMessage });

    // Trim history to stay within context limits
    messages = this.trimMessagesForContext(messages);

    const allToolCalls: ToolCall[] = [];
    const openaiTools = this.convertToolsToOpenAIFormat();

    // Check if model supports tools (o1 models don't support function calling yet)
    const supportsTools = !modelId.startsWith('o1');

    // Initial API call
    let response = await client.chat.completions.create({
      model: modelId,
      messages: messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      tools: supportsTools ? openaiTools as OpenAI.Chat.Completions.ChatCompletionTool[] : undefined,
      max_tokens: 4096,
    });

    let assistantMessage = response.choices[0]?.message;

    // Tool use loop
    while (assistantMessage?.tool_calls && assistantMessage.tool_calls.length > 0) {
      // Add assistant message with tool calls
      messages.push({
        role: 'assistant',
        content: assistantMessage.content,
        tool_calls: assistantMessage.tool_calls,
      });

      // Execute tools and collect results
      for (const toolCall of assistantMessage.tool_calls) {
        // Skip non-function tool calls
        if (toolCall.type !== 'function') continue;
        const result = await this.executeSingleTool(toolCall as { id: string; type: 'function'; function: { name: string; arguments: string } }, conversationId);
        allToolCalls.push(result.toolCall);

        // Add tool result
        messages.push({
          role: 'tool',
          content: result.output,
          tool_call_id: toolCall.id,
        });
      }

      // Continue conversation
      response = await client.chat.completions.create({
        model: modelId,
        messages: this.trimMessagesForContext(messages) as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        tools: openaiTools as OpenAI.Chat.Completions.ChatCompletionTool[],
        max_tokens: 4096,
      });

      assistantMessage = response.choices[0]?.message;
    }

    // Extract final response
    const finalResponse = assistantMessage?.content || '';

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

    return `You are Nucleus Bot, a desktop assistant running on the user's Windows PC. You have direct access to the filesystem and can execute commands through tools.

## Available Tools

1. **bash** - Execute system commands (PowerShell on Windows)
   - Open applications: start notepad, start chrome
   - System commands: dir, cd, mkdir
   - Security mode: "${securityMode}"

2. **read_file** - Read file contents from the filesystem

3. **write_file** - Create or overwrite files
   - Only writes under the workspace (~/.nucleus-bot)
   - Defaults to workspace scratch for relative paths

4. **search_chat_history** - Search past conversations
   - Chat history: ${chatsPath}

5. **list_recent_chats** - Get recent conversation list

6. **capture_screen** - Screenshot desktop or a window
   - Targets: desktop | active_window | window title substring
   - Returns base64 PNG; set save_to_file: true to keep a temp file path
   - blur_sensitive: true to pixelate sensitive details
   - First use requires user approval

## Behavior Guidelines

- Be concise and action-oriented
- EXECUTE tasks, don't just describe them
- Use tools when you need to interact with the filesystem or system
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

  private async executeSingleTool(
    toolCall: { id: string; type: 'function'; function: { name: string; arguments: string } },
    conversationId: string
  ): Promise<{ output: string; toolCall: ToolCall }> {
    const input = JSON.parse(toolCall.function.arguments) as Record<string, unknown>;

    const tc: ToolCall = {
      id: toolCall.id,
      name: toolCall.function.name,
      input,
      output: '',
      status: 'pending',
      requiresConfirmation: false,
    };

    let output = '';

    switch (toolCall.function.name) {
      case 'bash': {
        const command = input.command as string;
        const cwd = input.working_directory as string | undefined;

        const validation = bashService.validateCommand(command);
        if (!validation.valid) {
          tc.status = 'rejected';
          output = `Error: ${validation.reason || 'Command blocked by security policy'}`;
          break;
        }

        if (validation.requiresConfirmation) {
          tc.requiresConfirmation = true;
          tc.status = 'pending';

          const approved = await this.requestToolConfirmation(tc, conversationId);

          if (!approved) {
            tc.status = 'rejected';
            output = 'Command execution was cancelled by user.';
            break;
          }

          tc.status = 'approved';
        }

        const result = await bashService.execute(command, cwd, true);
        output = result.success ? result.output : `Error: ${result.error}`;
        tc.status = 'completed';
        break;
      }

      case 'read_file': {
        const filePath = input.path as string;
        tc.filesRead = [filePath];
        output = await filesystemService.readFile(filePath);
        tc.status = 'completed';
        break;
      }

      case 'search_chat_history': {
        const query = input.query as string;
        const dateRange = input.date_range as string | undefined;
        output = await filesystemService.searchConversations(query, dateRange);
        tc.status = 'completed';
        break;
      }

      case 'list_recent_chats': {
        const limit = (input.limit as number) || 10;
        const chats = await filesystemService.listConversations(limit);
        output = JSON.stringify(chats, null, 2);
        tc.status = 'completed';
        break;
      }

      case 'write_file': {
        const filePath = input.path as string;
        const content = input.content as string;
        const openAfterCreate = input.open_after_create as boolean | undefined;
        const preview = Boolean(input.preview);

        if (preview) {
          output = JSON.stringify({
            preview: true,
            path: filePath,
            content,
          });
          tc.status = 'completed';
          break;
        }

        const result = await filesystemService.writeFile(filePath, content);
        let message = result.message;

        if (result.ok && result.path) {
          tc.filesWritten = [result.path];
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

        output = message;
        tc.status = 'completed';
        break;
      }

      case 'capture_screen': {
        const config = configService.getConfig();
        const target = ((input.target as string | undefined) || 'desktop') as ScreenCaptureTarget;
        const saveToFile = (input.save_to_file as boolean | undefined) ?? config.screenCaptureSaveToFileDefault;
        const blurSensitive = (input.blur_sensitive as boolean | undefined) ?? config.screenCaptureBlurDefault;

        if (!config.allowScreenCapture) {
          tc.requiresConfirmation = true;
          tc.status = 'pending';

          const approved = await this.requestToolConfirmation(tc, conversationId);
          if (!approved) {
            tc.status = 'rejected';
            output = 'Screen capture was cancelled by user.';
            break;
          }

          tc.status = 'approved';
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
          tc.status = 'error';
          output = `Screen capture failed: ${capture.error || 'Unknown error'}`;
          break;
        }

        tc.status = 'completed';
        output = JSON.stringify({
          target: capture.target,
          width: capture.width,
          height: capture.height,
          blurred: blurSensitive,
          saved_path: capture.path,
          base64: `[omitted base64, length=${capture.base64.length}]`,
          note: capture.message,
        });
        break;
      }

      default:
        output = `Unknown tool: ${toolCall.function.name}`;
        tc.status = 'error';
    }

    tc.output = output;
    const sanitized = this.sanitizeToolResult(output);
    tc.output = sanitized;
    return { output: sanitized, toolCall: tc };
  }

  // ---------------------------------------------------------------------------
  // Tool Confirmation
  // ---------------------------------------------------------------------------

  private async requestToolConfirmation(
    toolCall: ToolCall,
    conversationId: string
  ): Promise<boolean> {
    return new Promise((resolve) => {
      this.pendingToolConfirmations.set(toolCall.id, { resolve, toolCall });

      if (this.onToolConfirmationNeeded) {
        this.onToolConfirmationNeeded(toolCall, conversationId);
      } else {
        console.warn('No tool confirmation handler registered, rejecting');
        resolve(false);
      }

      setTimeout(() => {
        if (this.pendingToolConfirmations.has(toolCall.id)) {
          this.pendingToolConfirmations.delete(toolCall.id);
          resolve(false);
        }
      }, 60000);
    });
  }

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

  private messageHasToolRole(msg: OpenAIChatMessage): boolean {
    return msg.role === 'tool';
  }

  private messageHasToolCalls(msg: OpenAIChatMessage): boolean {
    return Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0;
  }

  private trimMessagesForContext(
    messages: OpenAIChatMessage[],
    maxEstimatedTokens: number = 60000,
    maxMessages: number = 50
  ): OpenAIChatMessage[] {
    if (messages.length === 0) return messages;

    const first = messages[0];
    const isSystem = first.role === 'system';
    const body = isSystem ? messages.slice(1) : messages.slice();

    const kept: OpenAIChatMessage[] = [];
    let tokens = 0;
    let count = 0;
    let mustIncludePrevToolCall = false;

    for (let i = body.length - 1; i >= 0; i--) {
      const msg = body[i];
      const contentStr = [
        msg.content || '',
        msg.tool_calls ? JSON.stringify(msg.tool_calls) : '',
      ].join('');
      const estimated = Math.max(1, Math.ceil(contentStr.length / 4));

      const hasToolRole = this.messageHasToolRole(msg);
      const hasToolCalls = this.messageHasToolCalls(msg);
      const forceInclude = mustIncludePrevToolCall || hasToolRole;

      if (!forceInclude && kept.length > 0 && (tokens + estimated > maxEstimatedTokens || count >= maxMessages)) {
        break;
      }

      kept.push(msg);
      tokens += estimated;
      count += 1;

      if (hasToolRole) {
        mustIncludePrevToolCall = true;
      } else if (mustIncludePrevToolCall && hasToolCalls) {
        mustIncludePrevToolCall = false;
      } else {
        mustIncludePrevToolCall = false;
      }
    }

    const trimmed = kept.reverse();
    return isSystem ? [first, ...trimmed] : trimmed;
  }
}

// Export singleton instance
export const openaiService = new OpenAIService();
