// =============================================================================
// AGENT ORCHESTRATOR - nucleus-bot
// Provider-agnostic tool loop runner
// =============================================================================

import { Conversation, ToolCall, ToolDefinition } from '../shared/types';

export interface AgentTurnResult {
  response: string;
  toolCalls: ToolCall[];
  conversationId: string;
}

export interface ToolLoopAdapter<MessageType, ResponseType, ToolBlockType, ToolResultType> {
  buildMessages(conversation: Conversation | null, userMessage: string): MessageType[];
  trimMessages(messages: MessageType[]): MessageType[];
  buildSystemPrompt(): string;
  callLLM(args: {
    messages: MessageType[];
    systemPrompt: string;
    tools: ToolDefinition[];
  }): Promise<ResponseType>;
  hasToolUse(response: ResponseType): boolean;
  getToolBlocks(response: ResponseType): ToolBlockType[];
  appendAssistantMessage(messages: MessageType[], response: ResponseType): void;
  appendToolResults(messages: MessageType[], toolResults: ToolResultType[]): void;
  createToolResult(toolBlock: ToolBlockType, content: string): ToolResultType;
  extractFinalResponse(response: ResponseType): string;
}

export class AgentOrchestrator {
  async runTurn<MessageType, ResponseType, ToolBlockType, ToolResultType>(params: {
    userMessage: string;
    conversationId: string;
    conversation: Conversation | null;
    tools: ToolDefinition[];
    adapter: ToolLoopAdapter<MessageType, ResponseType, ToolBlockType, ToolResultType>;
    executeTool: (toolBlock: ToolBlockType) => Promise<{ output: string; toolCall: ToolCall }>;
  }): Promise<AgentTurnResult> {
    const {
      userMessage,
      conversationId,
      conversation,
      tools,
      adapter,
      executeTool,
    } = params;

    let messages = adapter.buildMessages(conversation, userMessage);
    const systemPrompt = adapter.buildSystemPrompt();

    let response = await adapter.callLLM({
      messages: adapter.trimMessages(messages),
      systemPrompt,
      tools,
    });

    const allToolCalls: ToolCall[] = [];

    while (adapter.hasToolUse(response)) {
      const toolBlocks = adapter.getToolBlocks(response);
      adapter.appendAssistantMessage(messages, response);

      const toolResults: ToolResultType[] = [];
      for (const toolBlock of toolBlocks) {
        const result = await executeTool(toolBlock);
        allToolCalls.push(result.toolCall);
        toolResults.push(adapter.createToolResult(toolBlock, result.output));
      }

      adapter.appendToolResults(messages, toolResults);
      response = await adapter.callLLM({
        messages: adapter.trimMessages(messages),
        systemPrompt,
        tools,
      });
    }

    return {
      response: adapter.extractFinalResponse(response),
      toolCalls: allToolCalls,
      conversationId,
    };
  }
}
