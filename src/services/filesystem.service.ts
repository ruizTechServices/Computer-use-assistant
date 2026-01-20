// =============================================================================
// FILESYSTEM SERVICE - nucleus-bot
// Manages chat history storage in hierarchical markdown files
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';
import matter from 'gray-matter';
import { 
  Conversation, 
  ConversationFrontmatter, 
  ConversationIndexEntry,
  Message,
  ToolCall 
} from '../shared/types';
import { CHATS_PATH, INDEX_PATH } from '../shared/constants';

class FilesystemService {
  private indexPath: string;

  constructor() {
    this.indexPath = path.join(INDEX_PATH, 'chat-index.json');
  }

  // ---------------------------------------------------------------------------
  // Path Utilities
  // ---------------------------------------------------------------------------

  private getDatePath(): string {
    const now = new Date();
    return path.join(
      CHATS_PATH,
      now.getFullYear().toString(),
      (now.getMonth() + 1).toString().padStart(2, '0'),
      now.getDate().toString().padStart(2, '0')
    );
  }

  private generateSlug(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  // ---------------------------------------------------------------------------
  // Conversation Management
  // ---------------------------------------------------------------------------

  async createConversation(initialTitle?: string): Promise<{ id: string; path: string }> {
    const id = uuidv4();
    const datePath = this.getDatePath();
    
    // Ensure directory exists
    if (!fs.existsSync(datePath)) {
      fs.mkdirSync(datePath, { recursive: true });
    }

    const title = initialTitle || 'New Conversation';
    const slug = this.generateSlug(title);
    const fileName = `${slug}-${id.slice(0, 8)}.md`;
    const filePath = path.join(datePath, fileName);

    const frontmatter: ConversationFrontmatter = {
      id,
      title,
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
      tags: [],
      summary: '',
    };

    const content = matter.stringify('', frontmatter);
    fs.writeFileSync(filePath, content);

    // Update index
    await this.updateIndex({
      id,
      title,
      created: frontmatter.created,
      updated: frontmatter.updated,
      path: filePath,
      tags: [],
    });

    return { id, path: filePath };
  }

  async loadConversation(conversationId: string): Promise<Conversation | null> {
    const indexEntry = await this.findInIndex(conversationId);
    if (!indexEntry) {
      return null;
    }

    try {
      const content = fs.readFileSync(indexEntry.path, 'utf-8');
      return this.parseMarkdownChat(content, indexEntry.path);
    } catch (error) {
      console.error('Failed to load conversation:', error);
      return null;
    }
  }

  async appendToConversation(
    conversationId: string,
    exchange: {
      user: string;
      assistant: string;
      toolCalls?: ToolCall[];
    }
  ): Promise<void> {
    const indexEntry = await this.findInIndex(conversationId);
    if (!indexEntry) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    let content = fs.readFileSync(indexEntry.path, 'utf-8');
    const parsed = matter(content);

    // Append new exchange
    let newContent = `\n## User\n${exchange.user}\n\n## Assistant\n${exchange.assistant}\n`;

    // Add tool calls if present
    if (exchange.toolCalls && exchange.toolCalls.length > 0) {
      for (const call of exchange.toolCalls) {
        newContent += `\n> **[TOOL: ${call.name}]**\n`;
        newContent += `> Input: \`${JSON.stringify(call.input)}\`\n`;
        newContent += `> Status: ${call.status}\n`;
        if (call.output) {
          const truncatedOutput = call.output.length > 500 
            ? call.output.slice(0, 500) + '...' 
            : call.output;
          newContent += `> Output: \`\`\`\n${truncatedOutput}\n\`\`\`\n`;
        }
      }
    }

    // Update frontmatter
    parsed.data.updated = new Date().toISOString();
    
    // Auto-generate title from first user message if still default
    if (parsed.data.title === 'New Conversation') {
      parsed.data.title = this.generateTitle(exchange.user);
    }

    // Generate summary from latest exchange
    parsed.data.summary = this.generateSummary(exchange.user, exchange.assistant);

    // Write updated content
    const updatedContent = matter.stringify(parsed.content + newContent, parsed.data);
    fs.writeFileSync(indexEntry.path, updatedContent);

    // Maybe rename file if title changed
    await this.maybeRenameFile(indexEntry, parsed.data.title);

    // Update index
    await this.updateIndex({
      ...indexEntry,
      title: parsed.data.title,
      updated: parsed.data.updated,
    });
  }

  private async maybeRenameFile(
    indexEntry: ConversationIndexEntry, 
    newTitle: string
  ): Promise<void> {
    const currentSlug = path.basename(indexEntry.path).split('-').slice(0, -1).join('-');
    const newSlug = this.generateSlug(newTitle);
    
    if (currentSlug !== newSlug && newSlug.length > 0) {
      const dir = path.dirname(indexEntry.path);
      const id = path.basename(indexEntry.path).split('-').pop()?.replace('.md', '');
      const newPath = path.join(dir, `${newSlug}-${id}.md`);
      
      try {
        fs.renameSync(indexEntry.path, newPath);
        indexEntry.path = newPath;
      } catch {
        // Ignore rename errors
      }
    }
  }

  private generateTitle(userMessage: string): string {
    // Take first sentence or first N words
    const cleaned = userMessage.replace(/\n/g, ' ').trim();
    const firstSentence = cleaned.split(/[.!?]/)[0];
    
    if (firstSentence.length <= 50) {
      return firstSentence;
    }
    
    const words = firstSentence.split(' ').slice(0, 6);
    return words.join(' ') + '...';
  }

  private generateSummary(user: string, assistant: string): string {
    const combined = `${user.slice(0, 100)} → ${assistant.slice(0, 100)}`;
    return combined;
  }

  // ---------------------------------------------------------------------------
  // Index Management
  // ---------------------------------------------------------------------------

  private async loadIndex(): Promise<ConversationIndexEntry[]> {
    try {
      if (!fs.existsSync(this.indexPath)) {
        return [];
      }
      const content = fs.readFileSync(this.indexPath, 'utf-8');
      return JSON.parse(content);
    } catch {
      return [];
    }
  }

  private async saveIndex(index: ConversationIndexEntry[]): Promise<void> {
    fs.writeFileSync(this.indexPath, JSON.stringify(index, null, 2));
  }

  private async updateIndex(entry: ConversationIndexEntry): Promise<void> {
    const index = await this.loadIndex();
    const existingIdx = index.findIndex(e => e.id === entry.id);
    
    if (existingIdx >= 0) {
      index[existingIdx] = entry;
    } else {
      index.push(entry);
    }
    
    await this.saveIndex(index);
  }

  async findInIndex(conversationId: string): Promise<ConversationIndexEntry | null> {
    const index = await this.loadIndex();
    return index.find(e => e.id === conversationId) || null;
  }

  async listConversations(limit: number = 20): Promise<ConversationIndexEntry[]> {
    const index = await this.loadIndex();
    
    // Sort by updated date, newest first
    const sorted = index.sort((a, b) => 
      new Date(b.updated).getTime() - new Date(a.updated).getTime()
    );
    
    return sorted.slice(0, limit);
  }

  async deleteConversation(conversationId: string): Promise<boolean> {
    const indexEntry = await this.findInIndex(conversationId);
    if (!indexEntry) {
      return false;
    }

    try {
      // Delete the markdown file
      if (fs.existsSync(indexEntry.path)) {
        fs.unlinkSync(indexEntry.path);
      }

      // Remove from index
      await this.removeFromIndex(conversationId);

      return true;
    } catch (error) {
      console.error('Failed to delete conversation:', error);
      return false;
    }
  }

  private async removeFromIndex(conversationId: string): Promise<void> {
    const index = await this.loadIndex();
    const filtered = index.filter(e => e.id !== conversationId);
    await this.saveIndex(filtered);
  }

  // ---------------------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------------------

  async searchConversations(query: string, dateRange?: string): Promise<string> {
    let searchPath = CHATS_PATH;

    // Narrow search path based on date range
    if (dateRange) {
      const rangePath = this.getDateRangePath(dateRange);
      if (rangePath && fs.existsSync(rangePath)) {
        searchPath = rangePath;
      }
    }

    const snippets = await this.searchConversationsInPath(searchPath, query, 5);

    if (snippets.length === 0) {
      return 'No matching conversations found.';
    }

    return JSON.stringify(snippets, null, 2);
  }

  private async searchConversationsInPath(
    searchPath: string,
    query: string,
    maxResults: number
  ): Promise<Array<{ file: string; title: string; snippet: string }>> {
    const lowerQuery = query.toLowerCase();
    const matches: Array<{ file: string; title: string; snippet: string }> = [];
    const stack: string[] = [searchPath];

    while (stack.length > 0 && matches.length < maxResults) {
      const currentPath = stack.pop();
      if (!currentPath) {
        continue;
      }

      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(currentPath, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        if (matches.length >= maxResults) {
          break;
        }

        const entryPath = path.join(currentPath, entry.name);

        if (entry.isDirectory()) {
          stack.push(entryPath);
          continue;
        }

        if (!entry.isFile() || !entry.name.endsWith('.md')) {
          continue;
        }

        try {
          const content = await fs.promises.readFile(entryPath, 'utf-8');
          if (!content.toLowerCase().includes(lowerQuery)) {
            continue;
          }

          const parsed = matter(content);
          const snippet = this.extractRelevantSnippet(parsed.content, query);

          matches.push({
            file: entryPath,
            title: parsed.data.title || 'Untitled',
            snippet,
          });
        } catch {
          // Skip files that can't be read
        }
      }
    }

    return matches;
  }

  private getDateRangePath(dateRange: string): string | null {
    const now = new Date();
    
    switch (dateRange.toLowerCase()) {
      case 'today':
        return this.getDatePath();
      
      case 'week': {
        // Return current month path (close enough)
        return path.join(
          CHATS_PATH,
          now.getFullYear().toString(),
          (now.getMonth() + 1).toString().padStart(2, '0')
        );
      }
      
      case 'month': {
        return path.join(
          CHATS_PATH,
          now.getFullYear().toString(),
          (now.getMonth() + 1).toString().padStart(2, '0')
        );
      }
      
      default:
        // Try to parse as YYYY-MM or YYYY-MM-DD
        const parts = dateRange.split('-');
        if (parts.length >= 2) {
          return path.join(CHATS_PATH, ...parts);
        }
        return null;
    }
  }

  private extractRelevantSnippet(content: string, query: string): string {
    const lines = content.split('\n');
    const queryLower = query.toLowerCase();
    
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(queryLower)) {
        // Return surrounding context
        const start = Math.max(0, i - 2);
        const end = Math.min(lines.length, i + 3);
        return lines.slice(start, end).join('\n');
      }
    }
    
    // Return first few lines if no match found
    return lines.slice(0, 5).join('\n');
  }

  // ---------------------------------------------------------------------------
  // Parsing
  // ---------------------------------------------------------------------------

  private parseMarkdownChat(content: string, filePath: string): Conversation {
    const parsed = matter(content);
    const messages: Message[] = [];
    
    // Parse the content into messages
    const sections = parsed.content.split(/^## /m).filter(Boolean);
    
    for (const section of sections) {
      const [roleLineRaw, ...contentLines] = section.split('\n');
      const roleLine = roleLineRaw.trim().toLowerCase();
      
      let role: 'user' | 'assistant' | 'system';
      if (roleLine === 'user') {
        role = 'user';
      } else if (roleLine === 'assistant') {
        role = 'assistant';
      } else if (roleLine === 'system') {
        role = 'system';
      } else {
        continue;
      }

      const messageContent = contentLines.join('\n').trim();
      if (messageContent) {
        messages.push({
          id: uuidv4(),
          role,
          content: messageContent,
          timestamp: parsed.data.updated || new Date().toISOString(),
        });
      }
    }

    return {
      frontmatter: parsed.data as ConversationFrontmatter,
      messages,
      filePath,
    };
  }

  // ---------------------------------------------------------------------------
  // File Reading (for Claude's tools)
  // ---------------------------------------------------------------------------

  async readFile(filePath: string): Promise<string> {
    try {
      // Security: ensure path is within allowed directories
      const resolvedPath = path.resolve(filePath);
      const homeDir = require('os').homedir();
      
      // Allow reading from home directory and below
      if (!resolvedPath.startsWith(homeDir)) {
        return `Error: Access denied to path outside home directory`;
      }

      if (!fs.existsSync(resolvedPath)) {
        return `Error: File not found: ${filePath}`;
      }

      const stats = fs.statSync(resolvedPath);
      if (stats.isDirectory()) {
        const files = fs.readdirSync(resolvedPath);
        return `Directory listing:\n${files.join('\n')}`;
      }

      const content = fs.readFileSync(resolvedPath, 'utf-8');
      
      // Truncate very large files
      if (content.length > 50000) {
        return content.slice(0, 50000) + '\n\n[... truncated, file too large ...]';
      }
      
      return content;
    } catch (error: unknown) {
      const err = error as Error;
      return `Error reading file: ${err.message}`;
    }
  }

  // ---------------------------------------------------------------------------
  // Conversation Path Getter (for browser viewing)
  // ---------------------------------------------------------------------------

  getConversationPath(conversationId: string): string | null {
    // Synchronous version for quick lookups
    try {
      const content = fs.readFileSync(this.indexPath, 'utf-8');
      const index: ConversationIndexEntry[] = JSON.parse(content);
      const entry = index.find(e => e.id === conversationId);
      return entry?.path || null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // File Writing (for Claude's write_file tool)
  // ---------------------------------------------------------------------------

  async writeFile(
    filePath: string,
    content: string
  ): Promise<{ ok: boolean; path?: string; message: string }> {
    try {
      const homeDir = os.homedir();
      let resolvedPath = filePath;

      if (filePath.startsWith('~')) {
        resolvedPath = path.join(homeDir, filePath.slice(1));
      } else if (!path.isAbsolute(filePath)) {
        resolvedPath = path.join(homeDir, 'Desktop', filePath);
      }

      resolvedPath = path.resolve(resolvedPath);

      // Restrict to home directory only
      const relative = path.relative(homeDir, resolvedPath);
      if (relative.startsWith('..') || path.isAbsolute(relative)) {
        return { ok: false, message: 'Error: Access denied (path outside home directory).' };
      }

      const dir = path.dirname(resolvedPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(resolvedPath, content, 'utf-8');
      return { ok: true, path: resolvedPath, message: `File created successfully: ${resolvedPath}` };
    } catch (error: unknown) {
      const err = error as Error;
      return { ok: false, message: `Error writing file: ${err.message}` };
    }
  }
}

// Export singleton instance
export const filesystemService = new FilesystemService();
