// =============================================================================
// TOOL LOGGER - nucleus-bot
// JSONL audit logging for tools and agent turns
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { LOGS_PATH } from '../shared/constants';
import { ToolCall } from '../shared/types';

interface AgentTurnLog {
  timestamp: string;
  conversation_id: string;
  model_id?: string;
  provider?: string;
  user_message: string;
  response: string;
  error_code?: string;
  credits_used?: number;
  credits_remaining?: number;
}

class ToolLogger {
  private toolLogPath: string;
  private turnLogPath: string;

  constructor() {
    this.toolLogPath = path.join(LOGS_PATH, 'tool-calls.jsonl');
    this.turnLogPath = path.join(LOGS_PATH, 'agent-turns.jsonl');
  }

  logToolCall(toolCall: ToolCall): void {
    const payload = {
      timestamp: new Date().toISOString(),
      tool_name: toolCall.name,
      input: toolCall.input,
      output: toolCall.output,
      status: toolCall.status,
      duration_ms: toolCall.duration_ms,
    };

    this.appendJsonLine(this.toolLogPath, payload);
  }

  logAgentTurn(log: AgentTurnLog): void {
    this.appendJsonLine(this.turnLogPath, log);
  }

  private appendJsonLine(filePath: string, payload: Record<string, unknown>): void {
    const line = JSON.stringify(payload) + '\n';
    try {
      fs.appendFileSync(filePath, line);
    } catch (error) {
      console.error('Failed to append log entry:', error);
    }
  }
}

export const toolLogger = new ToolLogger();
