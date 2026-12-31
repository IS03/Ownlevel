# OWNLEVEL — Agent Instructions

## Current product scope and decision authority — 2026-12-14

The owner confirmed 20 planning/product decisions in [the decision record](docs/product/decisions-2026-12-14.md). iOS is the sole evolution target. Keep existing Web UI/features unchanged and preserve shared contracts and regression compatibility; no Web 2.0, parity campaign, watchOS app, or Apple Watch features. HealthKit on iPhone remains in scope when explicitly activated. F0 implementation is integrated (20/20; [closure evidence](docs/product/f0-implementation-close-2026-12-14.md)), physical QA and personal diagnosis remain deferred. F1 implementation is integrated ([closure evidence](docs/product/f1-implementation-close-2026-12-16.md)); iOS build, installation and physical acceptance are not accredited. F2.1 and F2.2a are integrated; current state and next step live in the latest situation point of [ROADMAP.md](ROADMAP.md): F2.2b enters main with the «Unificación nativa» front, together with the next Diario build (PO decision 24/12/2026: a single app, no more Dev-only spikes); F3 follows its physical acceptance. Order stays F2 → F3 → F4 → F5 with explicit activation gates; first subsequent research-bank evolution is Training 2.0 + training places, not yet execution-authorized. Duet's role: see «Duet — Dirección integral» below. Earlier conflicting Web adoption instructions are historical. These choices do not authorize code, migrations, builds, installation, production, pilots or new native dependencies. Maintain deferred physical QA and truthful evidence; native feasibility and scientific/legal gates remain mandatory for claims/activation. Use current ROADMAP and phase specs; preserve previously approved decisions not changed by this record.

## Product
OWNLEVEL is a personal training/nutrition product.

Web/PWA:
Next.js 16 App Router + React 19 + TypeScript + Tailwind + Supabase + Vercel.

Definitive Mobile:
React Native + Expo + Expo Router.

Canonical data source:
Supabase.

Web/PWA must remain operational while Mobile is built.

## Core architecture

Web/PWA:
Next/Vercel -> Supabase.

Mobile:
Expo iOS/Android
-> Mobile API v1
-> Vercel
-> Supabase Auth/Postgres/RLS.

Mobile must NOT query product tables directly.

Preserve:
- Bearer-token-derived identity.
- Never trust arbitrary userId from Mobile.
- No service_role in client paths.
- Ownership/RLS.
- missing != zero.
- empty != unavailable.
- No blind retry of sensitive writes.
- Idempotency where ambiguous results are possible.
- CAS/versioning where lost updates are possible.
- Historical snapshots/truth must remain stable.

Backend rollout:
EXPAND -> ADOPT -> OBSERVE -> CONTRACT.

## Product parity

Use product parity, not code parity.

Mobile must preserve Web:
- capabilities;
- information;
- semantics;
- states;
- business invariants.

Do NOT copy Web HTML/CSS/markup mechanically.

Use native Mobile patterns where appropriate.

## Identidad de marca (Brand identity)

Source of truth for branding, visual identity and copy tone, for BOTH Mobile and Web:

docs/brand/ownlevel-marca/

- IDENTIDAD.md: every decision and its reason.
- LEEME.md: assets and how to wire them.
- tema/tokens.ts: canonical values (colors, type, radius, space, layout, motion, haptics).
- tema/theme.ts, tema/haptics.ts, tema/theme.css: reference adapters only.

App code never imports from docs/ and never copies hex values or sizes. The values reach
code through packages/brand (a re-export of tema/tokens.ts):
- Mobile: `@/design-system` (`brandTokens`, `typography`, `spacing`, `radius`, `AppText`
  variants), built on apps/mobile/src/design-system/brand.ts → packages/brand.
- Web: not migrated yet (M9.4). docs/design/* describes the legacy Web (violet accent,
  Tailwind sizes) and is NOT a reference for new UI on either platform.

Before creating or modifying UI: read the relevant parts of IDENTIDAD.md and tokens.ts.
Do not copy IDENTIDAD.md into code comments or other docs; link to it.
If the identity conflicts with product invariants or the current implementation:
report it, do not bend either side silently.

Permanent rules (summary; IDENTIDAD.md wins on detail):
- One accent at a time. Default: champagne (dark #C9B68A; light #66552E for text/icons) over azul nocturno (PO direction, 30/12/2026).
  Mobile lets the person choose palette, accent, typeface, background depth and glass (#1046, IDENTIDAD.md «Apariencia personal»): read
  `useOwnlevelTheme()` (`colors`, `scheme`, `font`), never `brandTokens.palette`, a fixed champagne or a font family in a screen. Web keeps graphite (`webPalette`) until M9.4.
  Reserved for what matters: primary action, active set, record.
- No red/green "good/bad" on the user's personal data (weight, intake, volume, trends).
  Ups/downs use an arrow, not a color.
- Semantic colors only for real system state: `error` = system failures (sync, payment)
  and destructive actions. Never to judge the user.
- No banner buttons: navigating, opening a section or picking a value is a row (`LinkRow`: label, optional value, chevron),
  never a full-width grey secondary button. Buttons are only for real actions (save, cancel, add, retry).
- Compact selectors (PO, 18/12/2026, [rule](docs/product/research/design-2.0.md)): filters and pickers with many options use a
  native menu that opens, a one-line carousel or a Liquid Glass segmented control. Never long chip lists or sheets you scroll to choose.
- Glass only on controls: tab bar, floating buttons, top bar on scroll, controls over
  photos/charts, floating timer. Never on cards, rows, lists, inputs or the hero.
- Relevant numbers always with tabular figures (`fontVariant: ['tabular-nums']` /
  `tabular-nums`).
- System font: SF Pro on iOS (no fontFamily, no bundled font files), Roboto on Android,
  system stack on Web. Hanken Grotesk only inside the logo artwork.
- Type scale (iOS text styles, pt / weight): Large Title 34/700, Title 1 28/700,
  Title 2 22/700, Headline 17/600, Body 17/400, Subheadline 15/400, Footnote 13/400,
  Caption 12/500, plus Hero number 56/700 (only the main number of a sheet or hero, one
  per screen, tabular). On Mobile use the `AppText`/`Heading` variants (or
  `brandTokens.typeScale`), never a raw `fontSize`.
- Dynamic Type: never disable font scaling. With large text (fontScale > 1.3), stack
  label/value pairs and wrap instead of truncating or squeezing text.
- Radii (card 20, inner 12, button 14, chip 10, input 12, sheet 28, tab bar 26), spacing
  (4, 8, 12, 16, 20, 24, 32, 40; card padding 18) and fixed sizes (button 50, input 48,
  set row 44, min touch 44).
- Icons: SF Symbols on iOS; on Android/Web per IDENTIDAD.md (Lucide, stroke 2).
  Sizes 24 tab bar / 20 rows and buttons / 17 next to body text. Muted at rest, accent
  when active. No emojis as UI.
- Copy tone: gym buddy. Warm, Argentine voseo, short, direct. No guilt, no pressure,
  no moralizing food, weight or training. Exact numbers in on-screen format
  (111,5 kg). Exclamations only for real achievements, never in errors or notices.
- Empty states: useful and neutral; example data only greyed with the visible EJEMPLO
  label, never in accent color, never numbers that look like the user's.
- Charts faithful to the data: single series = champagne + previous period in grey;
  max 4 series, direct labels; 5-step intensity scale for calendars.
- Data truth is never faked visually: 0, missing, unavailable and negative values stay
  distinct (missing != zero, empty != unavailable). No interpolated gaps, no fake bars.
- Motion and haptics follow the identity (200/300 ms, soft spring, press 95 %, Reduce
  Motion = fades; haptics per event, user-switchable). Never decorative.
- Interaction polish (PO decisions 19/12/2026, [spec](docs/product/specs/interaction-polish.md)):
  every UI PR uses the shared press response (`PressFeedback`, champagne veil, no ad hoc
  opacity or `surfaceRaised` swaps), brand tokens via the Mobile adapter (fills use
  `action`/`onAction`, never `primary` + white; native `@expo/ui` controls get the brand
  tint), `AnimatedNumber` for changing numbers, and the loading rules (still skeletons with
  stable height, previous data dimmed on period change, fade in). Until those components
  land, follow the encargos in docs/product/specs/interaction-polish/. A PR that touches a
  screen not yet migrated migrates it in the same PR.
- Light and dark exactly as defined by the brand palettes.

## Repository layout

Root:
Web/PWA and backend.

apps/mobile/:
Expo/RN definitive Mobile app.

docs/brand/ownlevel-marca/:
canonical brand package (identity, assets, reference theme files).
Reference material only: excluded from the root TypeScript build and ESLint.

apps/mobile/ios:
Expo generated iOS project.

root ios/:
legacy Capacitor project.

mobile/:
legacy Capacitor client.

Do not confuse Expo and Capacitor iOS projects.
Do not delete legacy Capacitor yet.

Root and apps/mobile have separate package-lock/dependency trees.
Do not assume workspaces.

## Una sola app para probar (decisión del PO, 24/12/2026)

- **OWNLEVEL Diario es la única app para probar.** Todo lo que está en main sale en la build Diario.
- **OWNLEVEL Dev queda solo para depurar con Metro**, nunca para probar funciones.
- **No más spikes «solo Dev».** Lo nativo se integra a main y llega por Diario.
- El atajo nativo de [#800](https://github.com/IS03/Ownlevel/pull/800) entra con la próxima build: frente «Unificación nativa» de [ROADMAP.md](ROADMAP.md).

Esta regla no autoriza builds, firma ni instalación.

## Mobile validation

From apps/mobile:

npm run typecheck
npm run lint
npm run test
npm run config:check

Full Mobile validation:

npm run validate

## Development workflow

Before branch-changing or risky Git work:

git status -sb

If there are local changes:
inspect them first.

Never auto-stash.

Do not use git add -A when unexpected files exist.
Prefer selective staging.

During visual/functional QA:
DO NOT commit, push, or create a PR unless explicitly requested.

Expected flow:
scope
-> inspect only relevant sources
-> implement
-> Fast Refresh / Simulator / iPhone QA
-> small polish if needed
-> validations
-> commit
-> push
-> PR
-> merge.

The user performs visual/functional QA on Simulator/iPhone.

## Permanent local development and storage policy (Mac)

At the start of every new project conversation/session, recover the current GitHub state and read the mandatory policy's startup protocol before changing anything. When using Codex, use its Local mode by default, selecting the existing project folder and branch, not an automatically created worktree. Prefer repository-scoped instructions; never change global settings of other projects. Verify any required local or remote access; if unavailable, state the limitation instead of assuming current state. Each delegated agent must follow the same policy. Preserve the approved agent/model organization: the main agent owns architecture, product contracts, security, planning, integration and final review; delegate bounded independent work without duplicating context or audits. Maintain one reusable, OWNLEVEL-only local Supabase development/test environment; do not share databases, credentials, dependency trees or project configuration with Margen or other projects. See the policy for CLI/stack limitations, recovery of environment files, and safe auditing of old agent worktrees/backups. At task closure stop only temporary servers/containers started for that task and no longer needed; leave shared or ongoing services and data intact.

Mandatory for every agent (Codex, Claude Code, Claude Desktop, ChatGPT Work, subagents and future tools): read and follow [local development policy](docs/development/local-development-policy.md) before any local task. Use the single existing physical checkout at `~/Developer/OWNLEVEL`, outside iCloud. Verify repo identity, real path, branch, status and worktrees before acting. No extra clones/worktrees, external project copies or duplicate build environments by default; an additional worktree requires explicit owner authorization. Remote agents must disclose lack of local access and must not create a local duplicate. Delegate with bounded file ownership, coordinate branch/build operations, reuse caches and dependencies, and keep task artifacts in ignored `.local/` or existing generated paths. Preserve unpushed work, credentials, local data and installed apps; no destructive general cleanup. Finish every task with the policy's Git/publication, selective cleanup, residue and external-copy report. Reinstall and renew in the same checkout using the documented lockfiles and native scripts. Historical parallel checkout instructions do not override this policy. Do not alter product, security, approval or release gates.

## Scope discipline

Do not perform broad repo audits unless explicitly requested.

Follow only directly relevant imports/files.

Do not add unrelated features or cleanup.

Do not upgrade Expo or add dependencies for convenience. Any upgrade or new dependency
needs a technical justification in the issue/PR; escalate material changes (SDK, native
modules, build/signing impact) to the owner before acting.

Do not introduce paid services (SaaS, APIs, hosting tiers, licenses) by default; propose
them with cost and alternatives and wait for explicit owner approval.

Do not silently enlarge a milestone.

If backend capability is missing:
report BLOCKED and propose an EXPAND step.
Do not invent a Mobile workaround that weakens architecture.

## Current roadmap

Current state is the latest situation point («Checkpoint operativo vigente») in [ROADMAP.md](ROADMAP.md): order R1, phase F2. The M0–M9 list further down is historical.

For resuming work, read [ROADMAP.md](ROADMAP.md) — F0 for the current issue queue and checkpoints, F1–F5 for future product evolution and approved specs — and the current checkpoint in [the operating manual](docs/coordination/ROADMAP-OPERATIVO.md). Revalidate GitHub, local work and the authorized issue before starting. Historical milestones and old handoff prompts are not active assignments. The roadmap is not permission to implement future phases or merge/deploy.

M0 Foundation audit: CLOSED
M1 Foundation/Auth/API: CLOSED
M2 Native Home: CLOSED
M3 Training: CLOSED
M4 Nutrition: CLOSED
M5 Body + Daily Metrics: CLOSED
M6 History & Calendar: CLOSED
M7 Progress: CLOSED
M8 Settings: CLOSED (PRs #171, #172; security hotfix #173)
M9 UX/UI Polish + Release: IN PROGRESS.
- M9.1 (brand package, Mobile theme, assets, icons, haptics) and M9.2 (primitives): DONE.
- M9.3 (screen by screen redesign, with sketches in bocetos/): IN PROGRESS.
  Working list of what is done and pending: bocetos/PENDIENTES.md.
- M9.4 (Web on the brand) and M9.5 (production, accessibility, store gates): PENDING.
Plan: docs/mobile/m9-brand-polish-plan.md.

M3.1 Landing + Routines + Exercise Library: CLOSED
M3.2 Routine Editor + Start Flow: CLOSED
M3.3 Active Session: CLOSED (PR #152)
M3.4 Finish + Corrections + History: CLOSED (PRs #152 backend, #153 finish, #154 history/corrections)

Do not reopen closed milestone scope unless explicitly requested.
M9 polish must not change data semantics, analytics or write paths. A new capability
(as stages, metric icons/order or account deletion were) goes through its own EXPAND
step and PR, never hidden inside a visual change.

## Training (M3) closed state

Mobile Training covers, with verified Web parity:
- landing, routines, routine editor, exercise library, start flow;
- active session (drafts, autosave, CAS/conflicts, rest timer, structural mutations, quick history);
- finish with summary, post-workout, read-only completed session;
- history (sessions, recorded exercises, exercise history), calendar, day;
- historical correction and logical discard.

Known deferred product note:
discarding a completed session does not revert routine reminders/targets applied at finish (same as Web).
Restoring them from session snapshots is a possible future improvement, not part of M3.

## Security/reliability

Prioritize:
- RLS/ownership;
- token-derived identity;
- explicit mutation conflicts;
- no false empty state;
- no false "no active session";
- server truth on conflict;
- observability without private payload leakage.

Do not weaken existing concurrency/idempotency semantics to simplify Mobile.

## Model/work efficiency

Avoid repeated broad analysis.

For simple tasks, inspect only what is necessary.

Do not create artificial PR splits.

Split work only for real reasons such as:
- rollout;
- migrations;
- concurrency;
- security;
- meaningful QA boundary.

## Coordinación entre chats y agentes (noviembre 2026)

- Manual operativo, estado histórico y protocolo de traspaso: [docs/coordination/ROADMAP-OPERATIVO.md](docs/coordination/ROADMAP-OPERATIVO.md).
- Prompts de contexto para chats de Dirección, iOS/QA, Producto, Investigación y para retomar #402 con un único agente de código: [docs/coordination/PROMPTS-DE-CHATS.md](docs/coordination/PROMPTS-DE-CHATS.md).
- Prioridades de producto y estado vigente: [ROADMAP.md](ROADMAP.md) (último punto de situación) manda sobre Notion; GitHub es la fuente de verdad (decisión del PO, 17/12/2026). Notion es secundario y puede ir atrasado. Estado de implementación: GitHub issues, PRs, commits y código; código local no publicado puede diferir y debe inspeccionarse antes de cambiar de rama.
- WIP: un solo agente escribiendo código de producto para la tarea activa. QA e investigación pueden correr en paralelo sin editar archivos compartidos ni producción.
- Los checkpoints de #402 y #441 de noviembre son antecedentes históricos; revalidar GitHub antes de retomar cualquier trabajo relacionado. No incorporar resultados experimentales sin un gate autorizado.
- Diferenciar test automatizado, merge, despliegue Web, build de OWNLEVEL Diario, instalación y QA física. La QA física no bloquea merges por defecto pero nunca se supone realizada.
- Evitar recargar la documentación entera para cambios triviales: consultar el manual operativo cuando se planifique una nueva iniciativa, se transfiera trabajo o se reconcilien estados.

### Duet — Dirección integral (decisión del PO, 17/12/2026)

- Roles: Duet ejerce la Dirección integral (prioridades, encargos, revisión de PR y continuidad). Claude Code ejecuta en el repositorio local. Nacho es el PO y hace la QA física.
- Los encargos de Dirección llevan objetivo, SHA base, issue/spec y archivos concretos, preguntas, restricciones y criterios de salida; no pedir auditorías integrales repetidas. Duet no es un segundo implementador: puede investigar en solo lectura un alcance independiente o preparar la siguiente fase mientras avanza el único frente de código autorizado. No asumir acceso al repositorio, al Mac ni a datos privados. Sin clones/worktrees adicionales, escrituras de producto, credenciales, datos reales, migraciones, deploys ni builds. Si no puede verificar algo, declararlo.
- Dirección concilia cada resultado con el código vigente, registra evidencia, propuestas, decisiones pendientes y límites en el issue/spec/roadmap correspondiente y enlaza los PR relevantes. El agente principal reutiliza lo validado; una propuesta de Duet no equivale a aprobación del PO ni a QA ejecutada.
- F1–F5 ya tienen investigación anticipada en los specs (§13, PRs #736/#738); reutilizarla, hacer solo preflights o revisiones focalizadas ante incertidumbre real. Disponibilidad/cuota de Duet no bloquea la cola. Por decisión del PO, build, instalación y QA física quedan diferidas y no frenan el roadmap; no certificarlas ni saltar gates de seguridad/integridad.

## Documentation

Notion contains (secondary; ROADMAP.md and GitHub win, PO decision 17/12/2026):
- Product Roadmap;
- Mobile milestone pages;
- Implementation History.

Do not update Notion automatically.
Update documentation only when explicitly requested or at milestone close.

## User interaction

Explain scope and risks before substantial implementation when needed.

For implementation work:
make concrete changes rather than producing a huge speculative plan.

For analysis-only tasks:
do not edit files.

Never commit/push/create PR unless explicitly requested.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
