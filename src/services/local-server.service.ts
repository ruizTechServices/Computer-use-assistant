// =============================================================================
// LOCAL SERVER SERVICE - nucleus-bot
// Serves pretty HTML versions of conversations
// =============================================================================

import express, { Application, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import matter from 'gray-matter';
import { Server } from 'http';
import { LOCAL_SERVER_PORT, CHATS_PATH } from '../shared/constants';
import { filesystemService } from './filesystem.service';

class LocalServerService {
  private app: Application;
  private server: Server | null = null;
  private port: number = LOCAL_SERVER_PORT;

  constructor() {
    this.app = express();
    this.setupRoutes();
  }

  // ---------------------------------------------------------------------------
  // Server Management
  // ---------------------------------------------------------------------------

  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.server) {
        resolve();
        return;
      }

      this.server = this.app.listen(this.port, '127.0.0.1', () => {
        console.log(`Local server running at http://127.0.0.1:${this.port}`);
        resolve();
      });

      this.server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          // Port in use, try another
          this.port++;
          this.server = null;
          this.start().then(resolve).catch(reject);
        } else {
          reject(err);
        }
      });
    });
  }

  stop(): void {
    if (this.server) {
      this.server.close();
      this.server = null;
    }
  }

  getUrl(conversationId: string): string {
    return `http://127.0.0.1:${this.port}/conversation/${conversationId}`;
  }

  // ---------------------------------------------------------------------------
  // Routes
  // ---------------------------------------------------------------------------

  private setupRoutes(): void {
    // Main conversation viewer
    this.app.get('/conversation/:id', async (req: Request, res: Response) => {
      try {
        const conversationId = req.params.id;
        const conversation = await filesystemService.loadConversation(conversationId);

        if (!conversation) {
          res.status(404).send(this.render404());
          return;
        }

        const html = this.renderConversation(conversation);
        res.setHeader('Content-Type', 'text/html');
        res.send(html);
      } catch (error) {
        console.error('Error rendering conversation:', error);
        res.status(500).send(this.renderError('Failed to load conversation'));
      }
    });

    // List all conversations
    this.app.get('/', async (_req: Request, res: Response) => {
      try {
        const conversations = await filesystemService.listConversations(50);
        const html = this.renderConversationList(conversations);
        res.setHeader('Content-Type', 'text/html');
        res.send(html);
      } catch (error) {
        console.error('Error listing conversations:', error);
        res.status(500).send(this.renderError('Failed to list conversations'));
      }
    });

    // Raw markdown file
    this.app.get('/raw/:id', async (req: Request, res: Response) => {
      try {
        const conversationId = req.params.id;
        const filePath = filesystemService.getConversationPath(conversationId);
        
        if (!filePath || !fs.existsSync(filePath)) {
          res.status(404).send('Not found');
          return;
        }

        const content = fs.readFileSync(filePath, 'utf-8');
        res.setHeader('Content-Type', 'text/markdown');
        res.send(content);
      } catch (error) {
        res.status(500).send('Error');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // HTML Rendering
  // ---------------------------------------------------------------------------

  private renderConversation(conversation: {
    frontmatter: { title: string; created: string; updated: string; tags: string[] };
    messages: Array<{ role: string; content: string; timestamp: string }>;
  }): string {
    const { frontmatter, messages } = conversation;
    
    const messagesHtml = messages.map(msg => {
      const isUser = msg.role === 'user';
      const contentHtml = marked.parse(msg.content, { async: false }) as string;
      const sanitizedHtml = sanitizeViewerHtml(contentHtml);
      
      return `
        <div class="message ${isUser ? 'user' : 'assistant'}">
          <div class="message-header">
            <span class="role">${isUser ? 'You' : 'Nucleus Bot'}</span>
          </div>
          <div class="message-content">${sanitizedHtml}</div>
        </div>
      `;
    }).join('\n');

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.escapeHtml(frontmatter.title)} - Nucleus Bot</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>${this.escapeHtml(frontmatter.title)}</h1>
      <div class="meta">
        <span class="date">Created: ${new Date(frontmatter.created).toLocaleString()}</span>
        <span class="date">Updated: ${new Date(frontmatter.updated).toLocaleString()}</span>
      </div>
      ${frontmatter.tags.length > 0 ? `
        <div class="tags">
          ${frontmatter.tags.map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
        </div>
      ` : ''}
    </header>
    
    <main class="messages">
      ${messagesHtml}
    </main>
    
    <footer>
      <a href="/">← All Conversations</a>
    </footer>
  </div>
</body>
</html>`;
  }

  private renderConversationList(conversations: Array<{
    id: string;
    title: string;
    updated: string;
    tags: string[];
  }>): string {
    const listHtml = conversations.map(conv => `
      <a href="/conversation/${conv.id}" class="conversation-item">
        <h3>${this.escapeHtml(conv.title)}</h3>
        <span class="date">${new Date(conv.updated).toLocaleDateString()}</span>
      </a>
    `).join('\n');

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Conversations - Nucleus Bot</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>Nucleus Bot</h1>
      <p class="subtitle">Your conversation history</p>
    </header>
    
    <main class="conversation-list">
      ${listHtml || '<p class="empty">No conversations yet.</p>'}
    </main>
  </div>
</body>
</html>`;
  }

  private render404(): string {
    return this.renderError('Conversation not found');
  }

  private renderError(message: string): string {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Error - Nucleus Bot</title>
  <style>${this.getStyles()}</style>
</head>
<body>
  <div class="container">
    <div class="error">
      <h1>Oops!</h1>
      <p>${this.escapeHtml(message)}</p>
      <a href="/">← Back to conversations</a>
    </div>
  </div>
</body>
</html>`;
  }

  // ---------------------------------------------------------------------------
  // Styles
  // ---------------------------------------------------------------------------

  private getStyles(): string {
    return `
      :root {
        --bg-primary: #0a0a0b;
        --bg-secondary: #141416;
        --bg-tertiary: #1c1c1f;
        --text-primary: #fafafa;
        --text-secondary: #a1a1aa;
        --text-muted: #71717a;
        --accent: #3b82f6;
        --accent-hover: #2563eb;
        --user-bg: #1e3a5f;
        --assistant-bg: #1c1c1f;
        --border: #27272a;
        --radius: 12px;
        --font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif;
        --font-mono: 'SF Mono', SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace;
      }

      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }

      body {
        font-family: var(--font-sans);
        background: var(--bg-primary);
        color: var(--text-primary);
        line-height: 1.6;
        min-height: 100vh;
      }

      .container {
        max-width: 800px;
        margin: 0 auto;
        padding: 2rem;
      }

      header {
        margin-bottom: 2rem;
        padding-bottom: 1.5rem;
        border-bottom: 1px solid var(--border);
      }

      header h1 {
        font-size: 1.75rem;
        font-weight: 600;
        margin-bottom: 0.5rem;
      }

      .subtitle {
        color: var(--text-secondary);
      }

      .meta {
        display: flex;
        gap: 1.5rem;
        color: var(--text-muted);
        font-size: 0.875rem;
        margin-top: 0.5rem;
      }

      .tags {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.75rem;
      }

      .tag {
        background: var(--bg-tertiary);
        padding: 0.25rem 0.75rem;
        border-radius: 9999px;
        font-size: 0.75rem;
        color: var(--text-secondary);
      }

      .messages {
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
      }

      .message {
        padding: 1.25rem;
        border-radius: var(--radius);
      }

      .message.user {
        background: var(--user-bg);
        margin-left: 2rem;
      }

      .message.assistant {
        background: var(--assistant-bg);
        border: 1px solid var(--border);
        margin-right: 2rem;
      }

      .message-header {
        margin-bottom: 0.5rem;
      }

      .role {
        font-weight: 600;
        font-size: 0.875rem;
        color: var(--text-secondary);
      }

      .message-content {
        color: var(--text-primary);
      }

      .message-content p {
        margin-bottom: 1rem;
      }

      .message-content p:last-child {
        margin-bottom: 0;
      }

      .message-content code {
        background: var(--bg-primary);
        padding: 0.2rem 0.4rem;
        border-radius: 4px;
        font-family: var(--font-mono);
        font-size: 0.875em;
      }

      .message-content pre {
        background: var(--bg-primary);
        padding: 1rem;
        border-radius: 8px;
        overflow-x: auto;
        margin: 1rem 0;
      }

      .message-content pre code {
        background: none;
        padding: 0;
      }

      .conversation-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }

      .conversation-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem 1.25rem;
        background: var(--bg-secondary);
        border-radius: var(--radius);
        text-decoration: none;
        color: var(--text-primary);
        transition: background 0.2s;
      }

      .conversation-item:hover {
        background: var(--bg-tertiary);
      }

      .conversation-item h3 {
        font-size: 1rem;
        font-weight: 500;
      }

      .conversation-item .date {
        color: var(--text-muted);
        font-size: 0.875rem;
      }

      footer {
        margin-top: 3rem;
        padding-top: 1.5rem;
        border-top: 1px solid var(--border);
      }

      footer a {
        color: var(--accent);
        text-decoration: none;
      }

      footer a:hover {
        text-decoration: underline;
      }

      .error {
        text-align: center;
        padding: 4rem 2rem;
      }

      .error h1 {
        font-size: 2rem;
        margin-bottom: 1rem;
      }

      .error p {
        color: var(--text-secondary);
        margin-bottom: 2rem;
      }

      .error a {
        color: var(--accent);
        text-decoration: none;
      }

      .empty {
        text-align: center;
        color: var(--text-muted);
        padding: 3rem;
      }

      @media (max-width: 640px) {
        .container {
          padding: 1rem;
        }

        .message.user {
          margin-left: 0.5rem;
        }

        .message.assistant {
          margin-right: 0.5rem;
        }

        .meta {
          flex-direction: column;
          gap: 0.25rem;
        }
      }
    `;
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, m => map[m]);
  }
}

export function sanitizeViewerHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span'
    ]),
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'title'],
      code: ['class'],
      span: ['class'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    disallowedTagsMode: 'discard',
  });
}

// Export singleton instance
export const localServerService = new LocalServerService();
