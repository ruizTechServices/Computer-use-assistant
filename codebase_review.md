# Codebase Review

## Repo Map (Key Folders/Files)

| Path | Purpose |
|------|---------|
| `src/main/` | Electron main process + preload |
| `src/renderer/` | React UI |
| `src/services/` | LLM, auth, config, filesystem, local server |
| `src/shared/` | Constants, types, IPC definitions |
| `forge.config.ts`, `webpack.*.ts`, `package.json` | Packaging/build configuration |
| `.env.example` | Environment variable template |

---

## 1. Executive Summary

### ✅ What Matches Goals

1. **Supabase Auth for Google OAuth**
   - Uses `signInWithOAuth` in Electron main (`auth.service.ts`)

2. **IPC-based communication**
   - Renderer talks to main via IPC, not direct Node APIs (`preload.ts`)

### ❌ What Violates Goals

| Issue | Location | Problem |
|-------|----------|---------|
| **API keys in Electron** | `openai.service.ts`, `claude-api.service.ts`, `llm-provider.service.ts`, `config.service.ts` | OpenAI/Anthropic keys stored locally; LLM calls made directly from Electron |
| **Supabase anon key hardcoded** | `auth.service.ts` | Electron should hold only session tokens, not Supabase keys |
| **Plaintext token storage** | `auth.service.ts`, `constants.ts` | Auth session persisted to `auth-state.json` instead of OS keychain |

### ⚠️ Risky / Missing

| Risk | Details |
|------|---------|
| **PKCE not explicit** | May be implicit, but not verifiable from code (`auth.service.ts`) |
| **No RLS migrations** | Cannot confirm Row Level Security is enforced |
| **No backend code** | Cannot verify JWT validation, rate limiting, LLM proxying, or email |
| **Auto-update incomplete** | Signing/notarization strategy missing (`forge.config.ts`) |

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     ELECTRON APPLICATION                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐    IPC    ┌──────────────────────────────┐   │
│  │   Renderer   │◄─────────►│         Main Process         │   │
│  │   (React)    │           │         (index.ts)           │   │
│  └──────────────┘           └──────────────────────────────┘   │
│         │                              │                        │
│         │                              ▼                        │
│         │                   ┌──────────────────────────────┐   │
│         │                   │         SERVICES             │   │
│         │                   ├──────────────────────────────┤   │
│         │                   │ • Auth (Supabase OAuth)      │   │
│         │                   │ • LLM (OpenAI/Anthropic)     │   │
│         │                   │ • Proxied mode (luis-ruiz)   │   │
│         │                   │ • Ollama (local)             │   │
│         │                   └──────────────────────────────┘   │
│         │                                                       │
└─────────┼───────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                       EXTERNAL SERVICES                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────┐  │
│  │   Supabase   │    │  LLM APIs    │    │  Backend API     │  │
│  │   (OAuth)    │    │ (OpenAI/     │    │ (luis-ruiz.com)  │  │
│  │              │    │  Anthropic)  │    │                  │  │
│  └──────────────┘    └──────────────┘    └──────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Auth Flow

1. OAuth starts in Electron window
2. Redirects to `https://luis-ruiz.com/nucleus/auth/callback`
3. Returns tokens in URL
4. Electron sets session (`auth.service.ts`)

### Token Storage (Current)

- Session tokens saved to `auth-state.json` (plaintext) ⚠️

### Backend (Not in Repo)

| Expected | Actual |
|----------|--------|
| Verify Supabase JWTs | Only external URLs referenced |
| Proxy LLM calls | — |
| Email service | — |
| Rate limiting | — |

---

## 3. Findings Table (Ranked by Severity)

| Severity | File Path(s) | What's Wrong | Why It Matters | Exact Fix |
|----------|--------------|--------------|----------------|-----------|
| **Critical** | `openai.service.ts`, `claude-api.service.ts`, `llm-provider.service.ts`, `config.service.ts`, `constants.ts` | Electron directly calls OpenAI/Anthropic using keys stored locally | Violates "Electron untrusted" and exposes keys to local compromise | Remove direct OpenAI/Anthropic clients from Electron; route all LLM calls through backend. Keep only short-lived access token in Electron. Default `authMode` to credits/subscription only. |
| **Critical** | `auth.service.ts` | Supabase anon key hardcoded in Electron main | Electron should not contain any Supabase keys per goal | Move Supabase access to backend or fetch via backend proxy; if still needed client-side, inject via runtime config and keep in renderer only. |
| **High** | `auth.service.ts`, `constants.ts` | Auth session persisted to `auth-state.json` | Tokens stored in plaintext; violates "OS keychain" requirement | Store tokens via OS keychain (e.g., `keytar` or Electron `safeStorage`) and remove file persistence. |
| **High** | `auth.service.ts` | PKCE is not explicitly set | Requirement is PKCE; current code relies on implicit behavior | Set `auth: { flowType: 'pkce' }` on Supabase client and ensure OAuth flow uses code+PKCE. Update server callback to exchange auth code. |
| **Medium** | (none found) | No Supabase RLS migrations/policies in repo | Cannot verify RLS enforcement | Add SQL migrations or `supabase/migrations/` with RLS policies using `auth.uid()` and enable RLS on user tables. |
| **Medium** | `forge.config.ts`, `package.json` | No auto-update strategy; signing/notarization not configured | Distribution goal requires secure updates and signing | Add auto-update tooling (e.g., `electron-updater` or forge publisher) and configure code signing/notarization. Document steps in README. |
| **Low** | `.env.example` | Shows secret placeholders (fine) but no enforcement | Could encourage env-based secrets in Electron build | Document that secrets must live on backend only; add lint rule or build-time check to prevent key bundling. |

---

## 4. Fastest Path to Compliance (Minimal Rewrites)

### Step 1: Disable "own_keys" Mode

- [ ] Set `authMode` default to server-proxied only
- [ ] Remove UI paths that collect API keys
- [ ] Update `llm-provider.service.ts` to always call backend

### Step 2: Move LLM Calls to Backend Only

- [ ] Delete/retire `openai.service.ts` and `claude-api.service.ts` usage from Electron
- [ ] Keep only the proxied `NUCLEUS_API_BASE` path

### Step 3: Fix Token Storage

- [ ] Replace `auth-state.json` persistence with OS keychain storage
- [ ] Store only access/refresh tokens; never write to disk

### Step 4: Enforce PKCE Explicitly

- [ ] Configure Supabase client with `flowType: 'pkce'`
- [ ] Ensure callback exchanges an auth code (not tokens in URL)

### Step 5: Add RLS Migrations

- [ ] Create `supabase/migrations/`
- [ ] Add `ALTER TABLE ... ENABLE RLS` plus policies using `auth.uid()`

### Step 6: Secure Distribution

- [ ] Add signing/notarization config
- [ ] Choose auto-update strategy (forge publisher or separate update server)
