import { describe, expect, it } from 'vitest';
import { AgentOrchestrator, ToolLoopAdapter } from '../services/agent-orchestrator.service';
import { ToolCall, ToolDefinition } from '../shared/types';

describe('AgentOrchestrator', () => {
  it('executes tool loop and returns final response', async () => {
    type Message = string;
    type ToolBlock = { id: string; name: string };
    type ToolResult = { id: string; content: string };
    type Response = { content: string; stop: 'tool_use' | 'stop'; toolBlocks: ToolBlock[] };

    let callCount = 0;

    const adapter: ToolLoopAdapter<Message, Response, ToolBlock, ToolResult> = {
      buildMessages: (_conv, userMessage) => [userMessage],
      trimMessages: (messages) => messages,
      buildSystemPrompt: () => 'system',
      callLLM: async () => {
        callCount += 1;
        if (callCount === 1) {
          return { content: '', stop: 'tool_use', toolBlocks: [{ id: '1', name: 'bash' }] };
        }
        return { content: 'done', stop: 'stop', toolBlocks: [] };
      },
      hasToolUse: (resp) => resp.stop === 'tool_use',
      getToolBlocks: (resp) => resp.toolBlocks,
      appendAssistantMessage: (messages, resp) => {
        messages.push(resp.content);
      },
      appendToolResults: (messages, toolResults) => {
        toolResults.forEach(result => messages.push(result.content));
      },
      createToolResult: (toolBlock, content) => ({ id: toolBlock.id, content }),
      extractFinalResponse: (resp) => resp.content,
    };

    const executeTool = async (toolBlock: ToolBlock): Promise<{ output: string; toolCall: ToolCall }> => ({
      output: `ok:${toolBlock.name}`,
      toolCall: {
        id: toolBlock.id,
        name: toolBlock.name,
        input: {},
        output: `ok:${toolBlock.name}`,
        status: 'completed',
        requiresConfirmation: false,
      },
    });

    const orchestrator = new AgentOrchestrator();
    const result = await orchestrator.runTurn({
      userMessage: 'hi',
      conversationId: 'conv-1',
      conversation: null,
      tools: [] as ToolDefinition[],
      adapter,
      executeTool,
    });

    expect(result.response).toBe('done');
    expect(result.toolCalls).toHaveLength(1);
  });
});
