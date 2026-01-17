# Nucleus Bot - Future Enhancement Roadmap

> Based on self-analysis from conversation `efdd9406-bc39-4bea-90c5-74da1fefe24c`  
> Reference: Ashka Stephen's "How to build agents with filesystems and bash" (Jan 9, 2026)

---

## Current State ✅

Nucleus Bot already implements the **filesystem + bash paradigm** correctly:
- Chat history as searchable markdown files in hierarchical structure
- Direct filesystem access via `read_file`, `write_file`
- Bash execution for system commands
- Natural file exploration with `ls`, `grep`, `find`
- Context loading on-demand rather than prompt stuffing
- Screen capture with blur/privacy options
- Ollama integration for local models

---

## Phase 1: Enhanced Contextual Memory Architecture

### 1.1 User Profile Learning
- [ ] Create `~/.nucleus-bot/memory/user-profile/` directory structure
- [ ] Track user preferences (coding style, preferred tools, common workflows)
- [ ] Store frequently accessed directories and projects
- [ ] Learn naming conventions and file organization patterns

### 1.2 Project Contexts
- [ ] Create `~/.nucleus-bot/memory/project-contexts/` structure
- [ ] Auto-detect project type from config files (package.json, Cargo.toml, etc.)
- [ ] Cache project-specific context (dependencies, scripts, architecture)
- [ ] Persist project state across sessions

### 1.3 Workflow Patterns
- [ ] Create `~/.nucleus-bot/memory/workflow-patterns/` structure
- [ ] Record common task sequences (e.g., "create component" → mkdir, touch, edit)
- [ ] Suggest workflow automation based on repeated patterns
- [ ] Allow user to save/name custom workflows

### 1.4 Relationship Graph
- [ ] Create `~/.nucleus-bot/memory/relationship-graph/` structure
- [ ] Map connections between files, topics, and conversations
- [ ] Enable semantic linking across chat history
- [ ] Surface related past discussions when relevant

---

## Phase 2: Proactive Intelligence Layer

### 2.1 Background File Monitoring
- [ ] Implement file watcher for key directories (using `chokidar` or similar)
- [ ] Detect changes in project files and surface relevant info
- [ ] Monitor build/test output files for errors
- [ ] Watch for new files that might need attention

### 2.2 Predictive Suggestions
- [ ] Analyze current context to predict next likely action
- [ ] Suggest: "I notice you're working on X, want me to run the dev server?"
- [ ] Offer relevant commands based on file type and project
- [ ] Learn from accepted/rejected suggestions

### 2.3 Smart Context Switching
- [ ] Detect when user switches directories/projects
- [ ] Automatically load relevant project context
- [ ] Preserve and restore conversation context per project
- [ ] Quick-switch between active project contexts

---

## Phase 3: Advanced Tool Ecosystem

### 3.1 `analyze_codebase` Tool
- [ ] Deep code understanding across projects
- [ ] Generate project structure summaries
- [ ] Identify dependencies and their relationships
- [ ] Find unused code, circular dependencies

### 3.2 `smart_search` Tool
- [ ] Hybrid semantic + keyword search
- [ ] Search across chat history, files, and code
- [ ] Rank results by relevance and recency
- [ ] Support natural language queries

### 3.3 `workflow_automation` Tool
- [ ] Learn and replay common task sequences
- [ ] Create reusable automation scripts
- [ ] Chain multiple tools together
- [ ] Support conditional logic and loops

### 3.4 `system_optimization` Tool
- [ ] Monitor system performance
- [ ] Suggest cleanup actions (temp files, caches)
- [ ] Track resource usage during development
- [ ] Identify slow processes

### 3.5 `cross_app_integration` Tool
- [ ] Bridge between different applications
- [ ] Orchestrate multi-app workflows
- [ ] Share context between tools (VS Code, browser, terminal)
- [ ] Support clipboard integration

---

## Phase 4: Local Model Hybrid Architecture

> Note: Ollama integration already exists in `ollama.service.ts`

### 4.1 Intelligent Routing
- [ ] Route simple queries to fast local models
- [ ] Use Claude for complex reasoning tasks
- [ ] Implement fallback chain (local → Claude)
- [ ] Track which model handles which query types best

### 4.2 Specialized Fine-Tuned Models
- [ ] Explore fine-tuning for code analysis
- [ ] Train on user's codebase patterns
- [ ] System management specialized model
- [ ] Fast classification model for query routing

### 4.3 Privacy-First Option
- [ ] Full local-only mode for sensitive work
- [ ] Selective cloud usage with user consent
- [ ] Clear indicators of where data is processed
- [ ] Encrypted local storage for sensitive context

---

## Phase 5: Visual Understanding & Interaction

> Note: Screen capture already exists in `screen-capture.service.ts`

### 5.1 Enhanced Visual Reasoning
- [ ] Send screenshots to vision-capable models
- [ ] Extract text from images (OCR)
- [ ] Understand UI layouts and elements
- [ ] Compare visual states (before/after)

### 5.2 UI Automation
- [ ] Click buttons and interact with UI elements
- [ ] Fill forms automatically
- [ ] Navigate between windows/tabs
- [ ] Record and replay UI interactions

### 5.3 Multi-Modal Workflows
- [ ] Combine text, images, and actions seamlessly
- [ ] Voice input/output integration
- [ ] Annotate screenshots with instructions
- [ ] Generate visual documentation

---

## Phase 6: Learning & Adaptation Engine

### 6.1 User Pattern Tracking
- [ ] Create `~/.nucleus-bot/learning/user-patterns/`
- [ ] Track how user works (time of day, task types)
- [ ] Learn preferred response styles
- [ ] Adapt verbosity based on context

### 6.2 Successful Workflow Recording
- [ ] Create `~/.nucleus-bot/learning/successful-workflows/`
- [ ] Record workflows that completed successfully
- [ ] Identify patterns in successful task completion
- [ ] Suggest proven approaches for similar tasks

### 6.3 Error Recovery Learning
- [ ] Create `~/.nucleus-bot/learning/error-recovery/`
- [ ] Track how errors were resolved
- [ ] Build knowledge base of fixes
- [ ] Proactively suggest fixes for known issues

### 6.4 Optimization Logs
- [ ] Create `~/.nucleus-bot/learning/optimization-logs/`
- [ ] Track performance improvements over time
- [ ] Identify bottlenecks in workflows
- [ ] Measure and improve response quality

---

## Implementation Priority

| Phase | Priority | Effort | Impact |
|-------|----------|--------|--------|
| Phase 1 (Memory) | 🔴 High | Medium | High |
| Phase 2 (Proactive) | 🟡 Medium | High | High |
| Phase 3 (Tools) | 🟡 Medium | High | Medium |
| Phase 4 (Local Models) | 🟢 Low | Medium | Medium |
| Phase 5 (Visual) | 🟢 Low | High | Medium |
| Phase 6 (Learning) | 🟡 Medium | High | High |

---

## Quick Wins (Start Here)

1. [ ] **Project context detection** - Read package.json/Cargo.toml on startup
2. [ ] **Session continuity** - Remember last conversation per project
3. [ ] **Workflow templates** - Pre-built common workflows (new component, new test, etc.)
4. [ ] **Smart search** - Basic semantic search over chat history
5. [ ] **File watching** - Monitor current project for changes

---

## References

- Ashka Stephen: "How to build agents with filesystems and bash" (Jan 9, 2026)
- Conversation: `~/.nucleus-bot/chats/2026/01/16/can-you-see-this-efdd9406.md`
- Current architecture: `src/services/` (claude-api, filesystem, bash, config, screen-capture, ollama)
