Findings (ordered by severity)

 [] High — Secrets baked in: Supabase project URL, anon key, OAuth redirect/host URLs are hard‑coded and shipped to clients; auth tokens are persisted in plaintext at auth-state.json, so anyone with local access can reuse them (auth.service.ts:17-24,75-134,415-536).

---

 [] High — Credits/subscription path skips persistence: proxied chat requests never append to markdown history or index, so chats vanish from the UI, browser viewer, and context for follow‑ups (llm-provider.service.ts (lines 217-292)).

---

 [] High — Command guardrails miss destructive aliases: rm/PowerShell Remove-Item (and related) aren’t in SAFE/MODERATE/BLOCKED lists, so in the default confirm-risky mode they run without confirmation, allowing recursive deletes via the bash tool (constants.ts (lines 47-106)); execution uses execSync on the main process (bash.service.ts (lines 135-193)).

--
 [] Medium — Main process blocking: shell commands execute synchronously with 30s timeout and 1 MB buffer, freezing the Electron main thread during long or noisy commands (bash.service.ts (lines 135-193)).

---

 [] Medium — PII leakage in system prompts: absolute home/Desktop paths and chat directory are sent to Anthropic/OpenAI in every prompt, exposing local filesystem layout unnecessarily (claude-api.service.ts (lines 319-388), openai.service.ts (lines 389-433)).

---

 [] Medium — Model list reports Claude even when no Anthropic key is configured, so the default model can fail with “API key not configured” at runtime instead of being hidden or disabled (llm-provider.service.ts (lines 82-120)).
Low — Local HTML viewer has no auth and serves raw markdown to any local process; bounded to 127.0.0.1 but still exposes conversations to other local users (local-server.service.ts (lines 33-119)).

---

 [] Low — Test coverage is effectively zero beyond a single sanitization test; none of the services or IPC paths are exercised (sanitization.test.tsx).

---

 ### Open questions / assumptions

Should command validation treat PowerShell aliases (rm, ri, Remove-Item) as high risk and require confirmation or blocking?
Is credits/subscription mode expected to keep local chat history in sync, or should it be cloud-only?

---

# Pros

* Clear layering (main/preload/renderer/services) with contextIsolation and nodeIntegration off, reducing renderer attack surface (preload.ts).

* Filesystem write/read helpers restrict access to the user’s home and default to Desktop; large reads are truncated and write paths are normalized (filesystem.service.ts).
 
* Tool confirmation hook is wired end-to-end for bash and screen capture, with 60s timeouts to avoid orphaned requests (claude-api.service.ts, openai.service.ts).

* Command executions are logged with timestamps and CWD for auditability (bash.service.ts).

* Local conversation viewer sanitizes rendered markdown before serving, limiting XSS risk (local-server.service.ts).
---

# Cons (beyond the findings)

Auth/session handling lacks encryption, rotation, or expiry checks on the persisted state; fetch calls have no timeout/backoff.
No rate limiting or output size controls on tool results fed back into LLMs (could bloat prompts).
UX risk: hotkey, tray, and model lists aren’t reloaded after config changes without restarting main.

---
Next steps (suggested)

 [] Externalize all secrets and OAuth URLs to env/config, encrypt persisted session data, and add fetch timeouts.
 [] Persist proxied conversations to disk and include tool call stubs to keep history consistent.
 [] Add destructive command patterns (rm, Remove-Item, rmdir, del, globbing) to BLOCKED/MODERATE lists and move shell execution off the main thread.
 [] Strip or generalize local paths from system prompts.
 [] Hide/disable providers with missing API keys and add smoke tests for IPC, auth flows, and tool execution.