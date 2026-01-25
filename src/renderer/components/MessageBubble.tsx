// =============================================================================
// MESSAGE BUBBLE COMPONENT - nucleus-bot
// Individual chat message display
// =============================================================================

import React, { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { Message } from '../../shared/types';
import './MessageBubble.css';

interface MessageBubbleProps {
  message: Message;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isUser = message.role === 'user';
  const modelLabel = !isUser && message.model
    ? `${message.model.name} / ${message.model.provider}`
    : null;

  const fileOps = useMemo(() => {
    const filesRead = new Set<string>();
    const filesWritten = new Set<string>();
    message.toolCalls?.forEach(tool => {
      tool.filesRead?.forEach(file => filesRead.add(file));
      tool.filesWritten?.forEach(file => filesWritten.add(file));
    });
    return {
      filesRead: Array.from(filesRead),
      filesWritten: Array.from(filesWritten),
    };
  }, [message.toolCalls]);

  // Simple markdown-like formatting
  const formatContent = (content: string): string => {
    // Convert code blocks
    let formatted = content.replace(
      /```(\w*)\n?([\s\S]*?)```/g,
      '<pre><code class="language-$1">$2</code></pre>'
    );
    
    // Convert inline code
    formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // Convert bold
    formatted = formatted.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // Convert italic
    formatted = formatted.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    
    // Convert line breaks
    formatted = formatted.replace(/\n/g, '<br>');
    
    return DOMPurify.sanitize(formatted);
  };

  return (
    <div className={`message-bubble ${isUser ? 'user' : 'assistant'}`}>
      {modelLabel && (
        <div className="message-meta">{modelLabel}</div>
      )}

      <div 
        className="message-content"
        dangerouslySetInnerHTML={{ __html: formatContent(message.content) }}
      />
      
      {/* Tool Calls Display */}
      {message.toolCalls && message.toolCalls.length > 0 && (
        <div className="tool-calls">
          {(fileOps.filesRead.length > 0 || fileOps.filesWritten.length > 0) && (
            <div className="file-ops">
              {fileOps.filesRead.length > 0 && (
                <div className="file-op">
                  <strong>Read:</strong> {fileOps.filesRead.join(', ')}
                </div>
              )}
              {fileOps.filesWritten.length > 0 && (
                <div className="file-op">
                  <strong>Written:</strong> {fileOps.filesWritten.join(', ')}
                </div>
              )}
            </div>
          )}

          <details className="tool-details">
            <summary>Tool details</summary>
            {message.toolCalls.map((tool, idx) => (
              <div key={idx} className={`tool-call ${tool.status}`}>
                <div className="tool-header">
                  <ToolIcon name={tool.name} />
                  <span className="tool-name">{tool.name}</span>
                  <span className={`tool-status ${tool.status}`}>
                    {tool.status}
                  </span>
                </div>
                {tool.name === 'bash' && (
                  <code className="tool-command">
                    {(tool.input as { command: string }).command}
                  </code>
                )}
                {tool.name === 'write_file' && (tool.input as { preview?: boolean; content?: string }).preview && (
                  <>
                    <pre className="tool-preview">
                      {(tool.input as { content?: string }).content || ''}
                    </pre>
                    <WritePreviewAction
                      path={(tool.input as { path?: string }).path || ''}
                      content={(tool.input as { content?: string }).content || ''}
                    />
                  </>
                )}
              </div>
            ))}
          </details>
        </div>
      )}
    </div>
  );
};

// Tool icon based on tool name
const ToolIcon: React.FC<{ name: string }> = ({ name }) => {
  switch (name) {
    case 'bash':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
      );
    case 'read_file':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      );
    case 'search_chat_history':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    default:
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
        </svg>
      );
  }
};

const WritePreviewAction: React.FC<{ path: string; content: string }> = ({ path, content }) => {
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  const handleApply = async () => {
    if (!path) return;
    setStatus('saving');
    try {
      const result = await window.electronAPI.approveWriteFile(path, content);
      setStatus(result.success ? 'done' : 'error');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="tool-preview-actions">
      <button
        type="button"
        className="tool-apply-btn"
        onClick={handleApply}
        disabled={status === 'saving' || status === 'done'}
      >
        {status === 'done' ? 'Applied' : status === 'saving' ? 'Applying...' : 'Apply write'}
      </button>
      {status === 'error' && <span className="tool-apply-error">Failed to write file</span>}
    </div>
  );
};

export default MessageBubble;
