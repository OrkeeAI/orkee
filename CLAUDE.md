# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Orkee is an AI agent orchestration platform consisting of a Rust CLI server and React dashboard. The CLI provides a REST API backend while the dashboard offers a web interface for monitoring and managing AI agents. Orkee features a SQLite-first architecture with optional cloud sync capabilities via Orkee Cloud for backup, sync, and collaboration features.

## Prerequisites

- Node.js v18+
- bun v1.0+ (package manager)
- Rust (latest stable) with cargo

## Build Profiles

- **`release`**: LTO enabled, codegen-units=1, strip=true, opt-level="s"
- **`release-ci`**: Inherits release but disables LTO, uses 16 codegen units for faster CI builds

## Architecture

### Monorepo Structure (24 Rust Packages + Dashboard + Agent Runner)

**Application Layer:**
- **CLI** (`packages/cli/`): Axum HTTP server + REST API (binary: `orkee`)
- **Dashboard** (`packages/dashboard/`): React SPA with Vite, Shadcn/ui, Tailwind CSS, Tauri 2.0 desktop wrapper
- **TUI** (`packages/tui/`): Ratatui terminal interface (standalone, no server dependency)
- **MCP Server** (`packages/mcp-server/`): Model Context Protocol server for Claude Code (binary: `orkee-mcp`)
- **Agent Runner** (`packages/agent-runner/`): TypeScript autonomous agent using Claude Agent SDK ("Ralph")

**Domain Layer:**
- `packages/projects/`, `packages/tasks/`, `packages/agents/` (5 agents in `config/agents.json`), `packages/models/` (14 models in `config/models.json`), `packages/executions/`, `packages/ideate/`, `packages/tags/`, `packages/settings/`, `packages/sandbox/`, `packages/prompts/`

**Infrastructure Layer:**
- `packages/api/` (HTTP handlers), `packages/storage/` (SQLite + migrations), `packages/security/` (ChaCha20-Poly1305), `packages/auth/` (OAuth), `packages/context/` (tree-sitter AST), `packages/cloud/`, `packages/preview/`

**Utility Layer:**
- `packages/core/`, `packages/config/`, `packages/formatter/`, `packages/git_utils/`, `packages/ai/` (usage tracking only)

### AI Architecture

**Strict separation: Frontend handles ALL AI calls, Backend is CRUD only.**

- **Frontend**: Vercel AI SDK (`generateObject()`, `streamText()`) routes through `/api/ai/{provider}/*` proxy
- **Backend (Rust)**: Save/retrieve data only. No AI provider HTTP calls.
- **Frontend AI services**: `packages/dashboard/src/services/{chat,prd,research,roundtable,dependency}-ai.ts`
- **Backend CRUD handlers**: `packages/api/src/ideate_*_handlers.rs`
- **AI package** (`packages/ai/`): Usage tracking and telemetry only.

### Communication & Real-Time Updates
- **Ports**: API on 4001 (`--api-port` / `ORKEE_API_PORT`), Dashboard on 5173 (`--ui-port` / `ORKEE_UI_PORT`)
- **API format**: `{success: boolean, data: any, error: string | null}`
- **SSE**: `/api/preview/events` with 200-event broadcast channel (`ORKEE_EVENT_CHANNEL_SIZE`)
- **Fallback**: 5-second polling after 3 failed SSE retries

### API Endpoints (26 router groups)
- Health: `/api/health`, `/api/status`, `/api/config`
- Projects: `/api/projects/*` (CRUD, export/import, open-in-editor)
- Tasks: `/api/projects/{project_id}/tasks/*` (CRUD, step generation, checkpoints)
- PRDs: `/api/projects/{project_id}/prds/*`
- Epics: `/api/projects/{project_id}/epics/*` (generation, decomposition, GitHub sync)
- Ideate: `/api/ideate/*` (60+ endpoints: sessions, sections, chat, roundtable, research, templates)
- AI Proxy: `/api/ai/{provider}/*` (Anthropic, OpenAI, Google, xAI credential proxying)
- Agent Runs: `/api/agent-runs/*` (Ralph run management with SSE events)
- Agents/Models/Executions: `/api/agents/*`, `/api/models/*`, `/api/executions/*`
- Sandboxes: `/api/sandboxes/*` (lifecycle, execution, metrics) + `/api/sandbox/*` (provider config)
- Preview: `/api/preview/*` (SSE events, server management, discovery)
- Cloud: `/api/cloud/*` (OAuth, sync, usage)
- Graph: `/api/projects/{project_id}/graph/*` (dependency, symbol, module graphs)
- Git/GitHub: `/api/git/{project_id}/*`, `/api/github/sync/*`
- Users/Settings/Security/Auth/Tags: `/api/{users,settings,security,auth,tags}/*`
- Telemetry/AI Usage/Templates: `/api/{telemetry,ai-usage,templates}/*`
- Directories: `/api/browse-directories`

### Dashboard
- **Stack**: React 18 + TypeScript, Vite, Shadcn/ui + Tailwind, TanStack React Query
- **Pages**: Projects, ProjectDetail, Templates, Sandboxes, AgentRuns, AgentRunDetail, Usage, Settings, OAuthCallback
- **State**: 7 React Context providers (Connection, Cloud, Auth, Theme, Telemetry, ModelPreferences)
- **AI**: Vercel AI SDK (`@ai-sdk/react`, `@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/xai`)
- **Visualization**: Recharts, Cytoscape/React Flow, XTerm
- **Tauri**: `macOSPrivateApi: true` for Dock control; `dev-wrapper.js` prevents orphaned Vite processes

### SQLx Query Strategy

**Hybrid approach**: Runtime queries (`sqlx::query()`) for dynamic construction in most packages. Compile-time queries (`sqlx::query!()`) for static queries in `orkee-api` (`context_handlers.rs`). Query cache in `.sqlx/` (10 files) generated via `cargo sqlx prepare --workspace`, required for CI/offline builds.

## Development Commands

```bash
# Install dependencies
bun install

# Start both CLI server and dashboard in development
turbo dev

# Build / test / lint
turbo build && turbo test && turbo lint

# Work on specific packages
turbo dev --filter=@orkee/dashboard    # Dashboard only
turbo dev --filter=@orkee/cli          # CLI only

# CLI-specific commands (run from packages/cli/)
cargo run --bin orkee -- dashboard                        # Start API (4001) + UI (5173)
cargo run --bin orkee -- dashboard --dev                  # Use local dashboard
cargo run --bin orkee -- dashboard --api-port 8080 --ui-port 3000  # Custom ports
cargo run --bin orkee -- tui                              # Launch TUI interface
cargo run --bin orkee -- projects list|show|add|edit|delete
cargo test                                                 # Run Rust tests
cargo build --release                                     # Production build
cargo build --features cloud                              # Build with cloud sync

# Dashboard-specific commands (run from packages/dashboard/)
bun run dev                             # Start Vite dev server
bun run build                          # Production build
bun run lint                           # Run ESLint

# Desktop app (Tauri) - MUST build CLI first
./rebuild-desktop.sh                   # Automated: Build CLI + Tauri app
# OR manually:
cargo build --release --package orkee-cli && bun run tauri build
```

## CLI Command Reference

```bash
orkee dashboard [--api-port 4001] [--ui-port 5173] [--restart] [--dev]
orkee tui [--refresh-interval 20] [--theme dark|light]
orkee projects list|show|add|edit|delete
orkee auth login|logout|status|refresh <provider>   # claude, openai, google, xai
orkee cloud enable|disable|sync|restore|list|status|login|logout
orkee security status|set-password|change-password|remove-password
```

## Data Storage

**SQLite Database** at `~/.orkee/orkee.db`: Local-first, ACID, FTS5 search, WAL mode, optional cloud sync.

**Schema** (80+ tables across 3 migrations in `packages/storage/migrations/`):
- **Core**: projects, users, user_agents, model_preferences, tags, project_tags
- **Tasks & Execution**: tasks, agent_executions, pr_reviews, agent_runs
- **PRD & Ideation**: prds, ideate_sessions, ideate_overview/features/ux/technical/roadmap/dependencies/risks/research/generations + 20 supporting tables
- **Epics**: epics, github_sync, work_analysis
- **Sandbox**: sandboxes, sandbox_executions, sandbox_env_vars/volumes/settings/provider_settings
- **Security**: encryption_settings, password_attempts, api_tokens, oauth_tokens
- **Analytics**: ai_usage_logs, telemetry_settings/events/stats
- **Config**: storage_metadata, system_settings
- **Search**: projects_fts, tasks_fts (FTS5 virtual tables)
- **Views**: active_projects, projects_with_git, project_search

**Migrations**: `001_initial_schema.sql`, `002_add_docker_username.sql`, `003_agent_runs.sql`. Reset dev DB: `rm ~/.orkee/orkee.db && cargo run`. Tests: `cargo test migration_integration_tests`.

**Legacy migration**: Auto-migrates from `~/.orkee/projects.json` to SQLite on first run.

## Environment Variables

**Ports**: `ORKEE_API_PORT` (4001), `ORKEE_UI_PORT` (5173), `ORKEE_DEV_MODE` (false), `ORKEE_CORS_ORIGIN` (auto)

**Security**: `BROWSE_SANDBOX_MODE` (relaxed), `ALLOWED_BROWSE_PATHS`, `SECURITY_HEADERS_ENABLED` (true)

**TLS**: `TLS_ENABLED` (false), `TLS_CERT_PATH`, `TLS_KEY_PATH`, `AUTO_GENERATE_CERT` (true), `ENABLE_HSTS` (false)

**Rate Limiting**: `RATE_LIMIT_ENABLED` (true), per-endpoint `RATE_LIMIT_{HEALTH|BROWSE|PROJECTS|PREVIEW|TELEMETRY|AI|USERS|SECURITY|SANDBOX|GLOBAL}_RPM`, `RATE_LIMIT_BURST_SIZE` (5)

**SSE**: `ORKEE_SSE_MAX_CONNECTIONS_PER_IP` (3), `ORKEE_SSE_MAX_DURATION_MINUTES` (30), `ORKEE_SSE_POLL_INTERVAL_SECS` (1)

**Cloud**: `ORKEE_CLOUD_TOKEN`, `ORKEE_CLOUD_API_URL` (https://api.orkee.ai)

**Preview/Discovery**: `ORKEE_DISCOVERY_ENABLED` (true), `ORKEE_DISCOVERY_INTERVAL_SECS` (30), `ORKEE_DISCOVERY_PORTS` (3000-5173), `ORKEE_STALE_TIMEOUT_MINUTES` (5), `ORKEE_CLEANUP_INTERVAL_MINUTES` (2)

**Telemetry**: `POSTHOG_API_KEY`, `ORKEE_TELEMETRY_ENABLED`, `ORKEE_TELEMETRY_ENDPOINT`, `ORKEE_TELEMETRY_DEBUG`. Privacy-first, opt-in, anonymous by default.

## Key Files

### CLI & API
- `packages/cli/src/bin/orkee.rs`: CLI entry point
- `packages/cli/src/api/mod.rs`: API router (26 groups)
- `packages/cli/src/lib.rs`: Server setup and middleware (Panic → CORS → Security Headers → Tracing → Rate Limiting → API Token → CSRF → Handlers)
- `packages/cli/src/middleware/`: CORS, rate limiting, security headers
- `packages/api/src/handlers.rs`: Project CRUD
- `packages/api/src/tasks_handlers.rs`: Task management
- `packages/api/src/ideate_*.rs`: 6 ideation handler files
- `packages/api/src/epic_handlers.rs`: Epic management
- `packages/api/src/agent_runs_handlers.rs`: Agent run management
- `packages/api/src/ai_proxy_handlers.rs`: AI provider proxying
- `packages/api/src/sandbox_handlers.rs`: Sandbox lifecycle

### Storage & Data
- `packages/storage/src/sqlite.rs`: SQLite implementation (includes orphaned reference cleanup on startup)
- `packages/storage/migrations/`: All database migrations

### Domain Packages
- `packages/projects/src/manager.rs`: Project CRUD operations
- `packages/ideate/src/`: chat_manager, discovery_manager, dependency_analyzer, build_optimizer, epic_manager, expert_moderator, github_sync
- `packages/agents/config/agents.json`: 5 agent definitions
- `packages/models/config/models.json`: 14 model definitions with pricing

### Dashboard
- `packages/dashboard/src/App.tsx`: Routing and providers
- `packages/dashboard/src/pages/`: Page components
- `packages/dashboard/src/services/`: 30+ API service modules
- `packages/dashboard/src/components/`: UI organized by feature (agent-runs, sandbox, prd, ideate, epics, git, graph, preview, cloud, tasks, settings)

### Agent Runner & MCP
- `packages/agent-runner/src/`: `index.ts` (entry), `loop.ts` (execution), `events.ts` (NDJSON)
- `packages/mcp-server/src/`: `main.rs`, `tools.rs`, `mcp.rs`

## Security Architecture

### Path Validation
- `packages/cli/src/api/path_validator.rs`: Three modes - `strict` (allowlist only), `relaxed` (home + allowed, default), `disabled`
- Always blocked: `/etc`, `/sys`, `/usr/bin`, `.ssh`, `.aws`, `.gnupg`

### Features
- **TLS**: rustls with auto-certificate generation
- **Rate Limiting**: Per-IP, per-endpoint with Governor crate
- **Headers**: CSP, HSTS, X-Frame-Options, X-Content-Type-Options
- **CORS**: Origin validation (localhost, 127.0.0.1, ::1, tauri://localhost)

### API Key Encryption (`packages/security/src/encryption/`)
- **Algorithm**: ChaCha20-Poly1305 AEAD
- **Machine-Based (Default)**: HKDF-SHA256. Transport encryption only - upgrade with `orkee security set-password`
- **Password-Based (Recommended)**: Argon2id. True at-rest encryption. 5 attempts, 15-min lockout.

## Agent Runner ("Ralph")

TypeScript subprocess using Claude Agent SDK. Reads PRD files, implements user stories autonomously.

- **Entry**: `packages/agent-runner/src/index.ts` → loop picks next story → invokes Agent SDK → tracks progress
- **Auth**: `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`, runs with `bypassPermissions`
- **Events**: NDJSON to parent process, relayed via SSE. Types: `run_started/completed/failed`, `iteration_started/completed/failed`, `story_completed`, `agent_text/tool`, `branch_created`, `pr_created/merged`
- **Dashboard**: `/agent-runs` (list), `/agent-runs/:id` (live SSE with story board and agent feed)

## Helper Scripts & Hooks

- `./check-ci.sh`: Pre-push CI mirror (`--fix`, `--no-tests`)
- `./scripts/release.sh`: Multi-platform release automation
- `./scripts/reset-dev.sh`: Dev environment reset
- `.githooks/pre-commit`: Warns if Rust files changed but `.sqlx/` cache not updated (non-blocking)

## Important Notes

- Dashboard requires the CLI server running; TUI works standalone
- API responses always follow `{success, data, error}` format
- Package manager: bun 1.2.23 (locked in root `package.json`)
- `turbo.json` configures Turborepo task orchestration
- Cloud sync in development (local SQLite fully functional)
- `scripts/sync-versions.js` keeps versions in sync across Rust/JS packages
- Preview servers: auto-discovers external dev servers, persists in `~/.orkee/server-registry.json`
- Installation: `npm install -g orkee` or download from GitHub releases
- Deployment: See `deployment/` folder (Docker, Nginx, SystemD)
- Desktop release: tag `desktop-v0.0.X`; CLI/npm release: tag `v0.0.X`

## Other Notes
- You run in an environment where `ast-grep` is available; whenever a search requires syntax-aware or structural matching, default to `ast-grep --lang rust -p '<pattern>'` (or set `--lang` appropriately) and avoid falling back to text-only tools like `rg` or `grep` unless explicitly requested.
