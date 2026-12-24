# AGENTS.md

Comprehensive operational guide for AI coding agents working on **SquareEight**.
For full feature-by-feature prose documentation, see [`SQUARE_EIGHT_DOCUMENTATION.txt`](./SQUARE_EIGHT_DOCUMENTATION.txt).

---

## 1. Project Identity & Stack

**SquareEight** is an offline-capable React 19 + Vite 8 + TypeScript 7 PWA housing:
- Full-featured **Chess** (local 2-player, Stockfish 19 WASM, 24 bots, 17 variants, Live Coach, Opening Coach, Learn, Puzzles/Rush, Endgames, Match Analysis, Archive, Online multiplayer).
- **17 additional Arcade & 3D Simulation Games** (including **Pixelpfad** and **Metro Dash 3D**) inside `GamesHub.tsx`, plus a unified **Leaderboards** tab (`LeaderboardWorkspace.tsx`, `leaderboardService.ts`).
- **Firebase Auth + Firestore** real-time multiplayer, presence, PMs, moderation, live spectating, RBAC Live-Ops Admin panel, and cross-player Leaderboards (`leaderboards/{userId}`).

| Layer | Technology & Key Files |
| --- | --- |
| UI & Styling | React 19.0.1, Tailwind CSS v4.3.3 (`@import "tailwindcss";` in `src/index.css`), `lucide-react`, `motion`, 8-preset CSS-variable Accent Color system (`:root[data-accent="*"]`) |
| Build & PWA | Vite 8.3.0 (`base: './'`), `vite-plugin-pwa` (Workbox precache limit 8 MB, `devOptions.enabled: false`), `vite.config.ts` |
| TypeScript | TS 7.0.2 (`noEmit`, `isolatedModules`, `allowImportingTsExtensions: true`, `@/*` -> repo root `./*`) |
| 3D / Engines | `three` 0.187.0 (Autobahn, Ski, Heist, Drift, Striker, Metro Dash), `chess.js` 1.4.0, `stockfish` 19 (`public/stockfish/*`) |
| Backend / Live | Firebase 13.4.0 (`src/firebase.ts`, `firestore.rules`, `firebase-blueprint.json`) |
| Local State | `localStorage` (`src/utils/storage.ts` & `src/utils/arcadeProgress.ts`) |
| Audio | 17 procedural Web Audio API synthesizers + embedded HTML audio in Casino |

**Dev Server**: Managed externally on port `3000` (`npm run dev` runs `vite --port=3000 --host=0.0.0.0`; HMR respects `DISABLE_HMR`). **Never** spawn long-running dev servers or watch processes directly.

---

## 2. Verification & Linting Commands

Always run type-checking and a production build after code changes:

```bash
npm run lint                  # tsc --noEmit (strict type & unused/broken import check)
npm run build                 # vite build (bundles chunks + copies src/assets -> dist/src/assets)
npx eslint firestore.rules    # Validates Firestore rules via @firebase/eslint-plugin-security-rules
```

Important config details:
- `eslint.config.mjs` intentionally ignores `dist/`, `docs/`, `node_modules/`, and `src/` — ESLint is scoped specifically to **Firestore security rules**.
- `vite.config.ts` defines manual vendor chunks (`vendor-three`, `vendor-firebase`, `vendor-chess`, `vendor-react`, `vendor-icons`) and a `copy-unbundled-src-assets` plugin that copies `src/assets` to `dist/src/assets` and mirrors `dist/` into `docs/` (preserving `CNAME` and `.nojekyll`, skipped when `GITHUB_ACTIONS=true`) so GitHub Pages `/docs` deploys never serve a stale snapshot.
- `public/stockfish/stockfish-19-lite-single.{js,wasm}` MUST remain in `includeAssets` in `vite.config.ts` so offline Chess AI works.

---

## 3. Complete Repository Map

```text
/
├── AGENTS.md                        # AI agent operational handbook (this file)
├── SQUARE_EIGHT_DOCUMENTATION.txt   # Complete human-readable architecture & feature reference
├── index.html                       # Entry HTML & meta tags (sync with metadata.json)
├── metadata.json                    # App name ("SquareEight") — NEVER rename "name"
├── vite.config.ts                   # Vite + Tailwind v4 + Workbox PWA + manualChunks
├── tsconfig.json                    # TS config (`@/*` -> `./*`, allowImportingTsExtensions)
├── eslint.config.mjs                # Firestore security-rules ESLint config
├── firebase-applet-config.json      # Managed Firebase client config (do NOT hand-edit)
├── firebase-blueprint.json          # Firestore schema blueprint
├── firestore.rules                  # Active production Firestore security rules
├── firestore.rules.test.ts          # Rules test suite
├── capacitor.config.json            # Capacitor 7 config (dev.runson.squareeight, https scheme)
├── scripts/configure-android.mjs    # Patches Gradle version/signing, Manifest, & mipmap icons
├── .github/workflows/
│   ├── deploy.yml                   # GitHub Pages deploy on main/master push
│   └── build-android-apk.yml        # Auto APK build & GitHub Release on push, v* tags, Release, or manual run
├── public/                          # PWA icons, favicons, robots.txt, sitemap.xml, CNAME, .nojekyll, stockfish/
├── docs/                            # Static GitHub Pages mirror synced from dist/ (.nojekyll, CNAME, sw.js)
└── src/
    ├── main.tsx                     # Mount wrapped in ErrorBoundary
    ├── App.tsx                      # Main shell, Chess workspace, mode router (large file — grep first!)
    ├── firebase.ts                  # Firebase Auth + Firestore init (experimentalForceLongPolling: true)
    ├── index.css                    # Tailwind v4 entry, touch-action rules, keyframes
    ├── hooks/                       # useAndroidBackButton, useFullscreen, useLiveArcadeReporter, useOnlineStatus, usePWAInstall, useStaffBadges
    ├── components/ (52 files)       # Game workspaces (incl. Pixelpfad & MetroDash), Chess/Lichess panels, GamesHub, LeaderboardWorkspace, Admin, EditStats, PM & StaffBadge UI
    ├── drift/                       # DriftViewport.tsx, driftModels.ts
    ├── heist/                       # HeistViewport.tsx, cityLayout.ts, heistModels.ts
    ├── metrodash/                   # metroEngine.ts, metroModels.ts
    ├── referee/                     # RefereePitchCanvas.tsx, VarReplayModal.tsx, referee{Models,Poses,Simulation}.ts
    ├── ski/                         # SkiViewport.tsx, skierModel.ts
    ├── striker/                     # StrikerViewport.tsx, strikerModels.ts
    ├── engine/ (17 files)           # autobahn*, hookshot*, pixelpfadEngine, lichessService, leaderboardService, stockfishService,
    │                                # botService, variantAi, online{Chess,Drift,Pool,Sketch}Service, adminService
    ├── data/ (12 files)             # brawlData, driftTracks, endgames, hookshotLevels, learnLessons,
    │                                # openingCoach, openings, pixelpfadLevels, poolTrickShots, puzzles, sketchWords, skiMaps
    ├── types/ (20 files)            # admin, arcade, autobahn, batcave, blockblast, brawl, brickblitz, casino,
    │                                # chess, dinorunner, drift, heist, hookshot, lichess, metrodash, pixelpfad, referee, sketch, ski, striker
    └── utils/ (29 files)            # appUrl, haptics, mobilePerf, storage, arcadeProgress, lazyChunks, elo, variants, crazyhouse,
                                     # bombChess, chessAbuseMonitor, chessMoveExplainer, liveCoachEngine, metroDashAudio, pixelpfad{Audio,Sprites}, *Audio.ts
```

---

## 4. All 16 Games, Leaderboards & Wiring Checklist

`ArcadeGameId` (`src/types/arcade.ts`) / `AdminControlledGameId` (`src/types/admin.ts`, excluding `leaderboards` navigation tab):

| ID | Title | Entry / Engine Files | Storage Key | Audio |
| --- | --- | --- | --- | --- |
| `chess` | SquareEight Chess | `App.tsx`, `stockfishService.ts`, `botService.ts`, `variantAi.ts`, `onlineChessService.ts`, `lichessService.ts` | `squareeight_matches_v1`, `squareeight_chess_elo_v1`, `squareeight_defeated_bots_v1`, `squareeight_defeated_sf_v1`, `squareeight_puzzles_v1`, `squareeight_endgames_v1`, `squareeight_learn_v1`, `squareeight_prefs_v1`, `squareeight_lichess_auth_v1`, `squareeight_lichess_pkce_v1` | `src/utils/sound.ts` |
| `ski` | Cork7 Alpine Ski | `SkiGameWorkspace.tsx`, `src/ski/*`, `src/data/skiMaps.ts` | `squareeight_ski_progress_v1` | `src/utils/skiAudio.ts` |
| `pool` | Pool 2.0 Billiards | `PoolGameWorkspace.tsx`, `onlinePoolService.ts`, `src/data/poolTrickShots.ts` | `squareeight_arcade_v1` | `src/utils/poolAudio.ts` |
| `heist` | Metro Heist 3D | `HeistGameWorkspace.tsx`, `src/heist/*` | `squareeight_heist_progress_v1` | `src/utils/heistAudio.ts` |
| `drift` | Apex GT Racing 3D | `DriftGameWorkspace.tsx`, `src/drift/*`, `onlineDriftService.ts`, `src/data/driftTracks.ts` | `squareeight_drift_v1` | `src/utils/driftAudio.ts` |
| `brawl` | Skybound Brawl | `BrawlGameWorkspace.tsx`, `BrawlCanvasArena.tsx`, `src/data/brawlData.ts` | `squareeight_brawl_progress_v1` | `src/utils/brawlAudio.ts` |
| `striker` | Striker Shootout 3D | `StrikerGameWorkspace.tsx`, `src/striker/*` | `squareeight_striker_v1` | `src/utils/strikerAudio.ts` |
| `referee` | Pitch Official: Referee Sim 3D | `RefereeGameWorkspace.tsx`, `src/referee/*` | `squareeight_referee_v1` | `src/utils/refereeAudio.ts` |
| `sketch` | SketchRush Online | `SketchGameWorkspace.tsx`, `SketchCanvasBoard.tsx`, `onlineSketchService.ts`, `src/data/sketchWords.ts` | `squareeight_sketch_v1` | `src/utils/sketchAudio.ts` |
| `hookshot` | Hookshot Courier | `HookshotGameWorkspace.tsx`, `hookshotEngine.ts`, `src/data/hookshotLevels.ts` | `squareeight_hookshot_v1` | `src/engine/hookshotAudio.ts` |
| `autobahn` | Autobahn Sim | `AutobahnGameWorkspace.tsx`, `autobahn{Engine,World,Models,Audio}.ts` | `squareeight_autobahn_v1` | `src/engine/autobahnAudio.ts` |
| `batcave` | Bat Cave | `BatCaveGameWorkspace.tsx`, `src/types/batcave.ts` | `squareeight_batcave_v1` | `src/utils/batCaveAudio.ts` |
| `blockblast` | Block Blast | `BlockBlastGameWorkspace.tsx`, `src/types/blockblast.ts` | `squareeight_blockblast_v1` | `src/utils/blockBlastAudio.ts` |
| `brickblitz` | Brick Blitz | `BrickBlitzGameWorkspace.tsx`, `src/types/brickblitz.ts` | `squareeight_brickblitz_v1` | `src/utils/brickBlitzAudio.ts` |
| `dinorunner` | Dino Runner | `DinoRunnerGameWorkspace.tsx`, `src/types/dinorunner.ts` | `squareeight_dinorunner_v1` | `src/utils/dinoRunnerAudio.ts` |
| `casino` | Grand Salon Casino | `CasinoGameWorkspace.tsx`, `public/assets/aistudio/grand-salon-casino_2_2765cee7.html` | `squareeight_casino_v1`, `grand_salon_casino_v3` | Embedded HTML audio |
| `pixelpfad` | Pixelpfad (Jump'n'Run) | `PixelpfadGameWorkspace.tsx`, `pixelpfadEngine.ts`, `src/data/pixelpfadLevels.ts`, `src/utils/pixelpfadSprites.ts` | `squareeight_pixelpfad_v1` | `src/utils/pixelpfadAudio.ts` |
| `metrodash` | Metro Dash 3D (Endless Runner) | `MetroDashGameWorkspace.tsx`, `src/metrodash/metroEngine.ts`, `src/metrodash/metroModels.ts` | `squareeight_metrodash_v1` | `src/utils/metroDashAudio.ts` |
| `crownclash` | Crown Clash 3D (Card Arena) | `CrownClashGameWorkspace.tsx`, `CrownClashCardArt.tsx`, `src/engine/crownClashEngine.ts`, `src/engine/crownClashModels.ts`, `src/data/crownClashCards.ts` | `squareeight_crownclash_v1` | `src/utils/crownClashAudio.ts` |

Also in `arcadeProgress.ts`: `squareeight_arcade_v1`, `sq8_applied_global_xp_epoch_v1`, `sq8_applied_user_xp_nonce_v1`, `sq8_applied_user_stat_override_nonce_v1`, `sq8_claimed_bonus_quests_v1`, `sq8_redeemed_promos_v1`.
Nicknames & Chat Identity: `squareeight_online_nickname` and `squareeight_nickname_saved_v1` (`src/engine/onlineChessService.ts`, inline save prompt on home/hub, editable in Preferences). `loadUserNickname` prioritizes `hasSavedDeviceNickname()` over stale Firestore/Google `displayName`, broadcasts `NICKNAME_CHANGED_EVENT`, and all chats/PMs/lobbies (`OnlineChessChatPanel.tsx`, `PlayerPmModal.tsx`, `LichessChatPanel.tsx`, `SketchGameWorkspace.tsx`, `PoolGameWorkspace.tsx`, `DriftGameWorkspace.tsx`, and `AdminPanelModal.tsx`/`adminStartOrOpenPm`) display and send the saved Settings nickname rather than generic `"You"`, Google `displayName`, or email prefixes.
Leaderboards (`LeaderboardWorkspace.tsx`, `src/engine/leaderboardService.ts`): `squareeight_my_leaderboard_v1`, `squareeight_leaderboards_cache_v1`, `squareeight_leaderboard_champions_v1`, `squareeight_leaderboard_cloud_backfill_v1`, `squareeight_leaderboard_hidden_v1`.
- 17 categories (`xp` + all 16 `ArcadeGameId`s), unlimited cursor-based paginated queries (`PAGE_SIZE = 500`, `MAX_PAGES = 20`, rendering `#4 to #N` and total ranked player count).
- **Per-game primary metrics**: `xp` (`xp`), `chess` (`chessRating` Elo), `drift` (`driftBestScore`), `ski` (`skiBestScore`), `pool` (`poolWins`), `heist` (`heistBestScore`), `brawl` (`brawlWins`), `striker` (`strikerGoals`), `referee` (`refereeXp`), `sketch` (`sketchBestScore`), `hookshot` (`hookshotParcels`), `autobahn` (`autobahnKm`), `batcave` (`batcaveBestScore`), `blockblast` (`blockblastBestScore`), `brickblitz` (`brickblitzBestScore`), `dinorunner` (`dinorunnerBestScore`), `casino` (**`casinoBestProfit`** peak net profit above €500 starting bankroll).
- Players with secondary metrics (e.g. `poolBallsPotted`, `brawlTotalKos`, `sketchWins`, `driftChampWins`, `casinoBestWin`, `casinoBestDay > 1`, partial Autobahn km) are also synced and eligible.
- Cloud backfill (`backfillCloudHistoryForUser`) recovers historical stats once per UID from `singleplayerChessGames`, `chessGames`, `poolGames`, `driftRooms`, and `sketchRooms`.
- **Leaderboard Removal, Guest/Player Display Filter, Bulk Cleanup & Self-Hide**: Public leaderboards, saved `#1` champions, Speedrun stage boards, and the `AdminPanelModal.tsx` **Online Users** tab (`visiblePresenceList`, `onlineNowRecords`, `filteredPresence`, `hostBreakdown`) automatically hide any nickname containing `guest` or `player` (case-insensitive, via `isHiddenLeaderboardNickname` in `leaderboardService.ts` and `speedrunService.ts`), while **Public Leaderboard Entries** inside `AdminPanelModal.tsx` still lists them for moderation and deletion (and raw `presenceList` is still passed to stale-heartbeat pruning). Players can remove their own entry via `Leave Board` (`removeLeaderboardEntry`, sets `squareeight_leaderboard_hidden_v1` until `Sync & Save`), and admins with `moderateUsers` can remove any entry (`adminRemoveFromLeaderboard`, logs `LEADERBOARD_REMOVE`) from `LeaderboardWorkspace.tsx` (Podium/Table) or `AdminPanelModal.tsx` (Online Players / Public Leaderboard Entries / direct UID), or bulk-purge any nickname containing `guest` (case-insensitive) plus generic `Player` names (`isGuestOrPlayerNickname`, `adminRemoveGuestAndPlayerEntries` in `adminService.ts`) via the inline two-step `Delete Guest / Player` confirmation button inside `AdminPanelModal.tsx` (cleans matching entries across `leaderboards`, `onlinePresence`, and `speedrunRecords` while skipping the acting admin's own UID).
- **Manual Player Stat Editing (`AdminEditStatsModal.tsx`, `adminSetPlayerStats`, `subscribeToMyStatOverride`, `applyManualStatsToLocalStorage`)**: Admins with `moderateUsers` can inspect and edit `nickname`, `title` (custom free-text + one-tap preset chips from `ARCADE_UNLOCKABLES`, automatically unlocked locally on apply), `xp` (promoted top section with live `getRankLevel` preview & quick chips `0`, `+100`..`+10k`), `streakDays`, and all remaining 31 leaderboard game stats from `LeaderboardWorkspace.tsx` (Podium & Table rows, titles visible on mobile too) or `AdminPanelModal.tsx` (`Edit Title & XP` on online players, leaderboard list, pasted UID; `Edit Reporter`/`Edit Reported` in Inbox; `Edit Player` in PM threads). Saving updates `/leaderboards/{uid}` (preserving `uid` & `accountType`), publishes `/statOverrides/{uid}` (`overrideNonceMs`), logs `STATS_OVERRIDE`, applies own-UID edits immediately, and syncs live into `localStorage`, `App.tsx`, and `GamesHub.tsx` (via `ARCADE_XP_CHANGED_EVENT` & `storage` listener).
- **Site-Wide Verified Admin & Staff Standout UI (`StaffBadge.tsx`, `useStaffBadges.ts`, `staffBadges/{userId}`)**:
  - Verified owners (`role: 'owner'`, amber-gold Crown badge & gilded tiles) and moderators/custom roles (`role: 'moderator'`, role-colored ShieldCheck badge & tinted tiles) are synced via `syncMyStaffBadge`, `saveAdminMember`, and `saveAdminRole` into the public non-PII `/staffBadges/{userId}` collection (cached in `squareeight_staff_badges_v1`) and consumed via a single ref-counted Firestore listener in `useStaffBadges`.
  - Highlighted across `GamesHub.tsx` (role-aware Admin toolbar button, Verified Staff Spotlight tile, status bar tag), `LeaderboardWorkspace.tsx` (Personal Standing card, Podium tiles, Rankings rows), `App.tsx` / `PlayerBar.tsx` / `OnlineChessPanel.tsx` / `OnlineChessChatPanel.tsx` (Chess seat bars, challenges, active rooms, Match Chat), `SketchGameWorkspace.tsx` (rooms, player roster, podium, chat), `PoolGameWorkspace.tsx` (scoreboard tiles, active room players, open tables), `DriftGameWorkspace.tsx` (Driver/Rival dark-surface tiles, public racing lobbies), and `AdminPanelModal.tsx` (online players & leaderboard rows).

**When adding/modifying a game**, keep in sync:
1. `src/types/arcade.ts` (`ArcadeGameId`, `DailyChallengeMetric`, `ArcadeUnlockCategory`)
2. `src/types/admin.ts` (`AdminControlledGameId`)
3. `src/components/GamesHub.tsx` (card, stats, launcher)
4. `src/utils/arcadeProgress.ts` (daily counters & XP rewards)
5. `src/utils/storage.ts` (typed load/save helpers)
6. `src/utils/lazyChunks.ts` (lazy-load heavy workspaces)
7. `src/engine/leaderboardService.ts` + `firestore.rules` + `firebase-blueprint.json` (leaderboard fields & category)
8. `src/App.tsx` (routing switch & fullscreen/back handler)

---

## 5. Firebase, Firestore & Security Rules

Project ID: `buoyant-totality-b5v9p`
Database ID: `ai-studio-squareeight-a949b75b-1288-4d22-bc98-920d59c3f707`
Client init uses `experimentalForceLongPolling: true` in `src/firebase.ts` for sandboxed iframe stability.

### Firebase Rules Deployment Status
- **`firestore.rules`**, **`DRAFT_firestore.rules`**, **`firebase-blueprint.json`**, **`security_spec.md`**, and **`firestore.rules.test.ts`** are synchronized for `leaderboards/{userId}` (including `casinoBestProfit`, `guest -> google` `accountType` transitions, `moderateUsers` admin `get` access on non-public/legacy entries, and schema-drift safe `delete+setDoc` recreate inside `adminSetPlayerStats`), `users/{userId}` & `onlinePresence/{userId}` (`moderateUsers` custom nickname editing, synced best-effort on stat override), `/statOverrides/{userId}` (strict admin-only writes via `hasAdminPerm('moderateUsers')`, owner-readable command delivery), `/staffBadges/{userId}` (public non-PII role badge documents), and full 19-game Live-Ops support (`disabledGames.size() <= 25`, plus `casino`, `pixelpfad`, `metrodash`, `crownclash` across `featuredGame`, `bonusQuestGame`, `tournamentGame`, `onlinePresence.activeGame`, `playerAlerts.targetGame`, `feedbackReports.gameArea`, `liveArcadeSessions.gameId`, and `casinoRounds`/`casinoBestWin` quest metrics).
- **Offline Games Gating**: Toggling a game offline inside `AdminPanelModal.tsx` (`handleToggleGameDisabled`) publishes immediately to `/arcadeConfig/global` (`saveGlobalArcadeConfig` cap 25). For non-admins, offline games are completely hidden across `App.tsx` (nav bar, header CTA, active-view guard), `GamesHub.tsx` (unified 2-column grid for all 19 `<article>` cards, Spotlight picker/card, bonus quest, daily challenges, XP Locker tabs/items), and `LeaderboardWorkspace.tsx`, while verified admins still see them badged `Offline · Admin Preview`.
- **ESLint**: `firestore.rules` passed `npx eslint firestore.rules` with zero errors on 2026-12-23.
- **Pending Deploy**: Re-deploying `firestore.rules` via `DeployRules`/`deploy_firebase` previously returned `"The caller does not have permission"`. Publish `firestore.rules` to Firebase project **`buoyant-totality-b5v9p`** (database **`ai-studio-squareeight-a949b75b-1288-4d22-bc98-920d59c3f707`**) as a project owner. Prior rules were deployed on 2026-12-22.

### Complete Collection Map (`firestore.rules` & `firebase-blueprint.json`)
- **Users, Leaderboards & Safety**: `users/{userId}`, `leaderboards/{userId}`, `statOverrides/{userId}`, `staffBadges/{userId}`, `onlinePresence/{userId}`, `bannedUsers/{userId}`, `xpResets/{userId}`
- **Admin & Live-Ops**: `arcadeConfig/{configId}`, `adminRoles/{roleId}`, `admins/{userId}`, `adminAuditLogs/{logId}`, `playerAlerts/{alertId}`, `feedbackReports/{reportId}`, `adminChats/{chatId}/messages/{messageId}`, `liveArcadeSessions/{sessionId}`
- **Multiplayer Games**:
  - `chessGames/{gameId}` + `/messages/{messageId}`
  - `singleplayerChessGames/{matchId}` (live solo spectating)
  - `poolGames/{gameId}`
  - `driftRooms/{roomId}`
  - `sketchRooms/{roomId}` + `/players/{playerId}`, `/strokes/{strokeId}`, `/messages/{messageId}`, `/drawerSecret/{secretId}`

**Rules**:
- Never loosen `firestore.rules` to silence permission errors.
- Always check `firebase-blueprint.json` + run `npx eslint firestore.rules` after changing rules.
- Online Chess (`moves[]`), Pool (`balls[]`), and Drift (`encodeDriftPeerPacket`) intentionally pack state into compact delimited string tokens to satisfy strict Firestore rule validation. Keep encodings backward-compatible.
- Single-player game saves belong in `localStorage` (`src/utils/storage.ts`), NOT Firestore (except aggregated public high-score snapshots in `leaderboards/{userId}`).

---

## 6. Hard Rules & Common Gotchas

1. **Search before reading huge files**: `src/App.tsx`, `src/engine/adminService.ts`, `src/engine/autobahnEngine.ts`, and `src/components/AutobahnGameWorkspace.tsx` are very large. Use `grep -n` first and read targeted line windows.
2. **Tailwind only**: No extra `.css` files or large inline style dumps. Use `whitespace-nowrap` on compact HUD buttons.
3. **Mobile & Touch**: `src/index.css` sets `touch-action: none` on `canvas` and `[data-touch-control="true"]`, and forces `font-size: 16px` on mobile inputs to stop iOS zoom. Use `useFullscreen()` for fullscreen (auto-falls back to CSS viewport lock on iOS/iframes).
4. **No browser popups**: Never use `window.alert` or `window.open`.
5. **No secrets**: Never hardcode API keys or credentials.
6. **Never rename `metadata.json`'s `"name"` field.**
7. **Zero UI clutter**: No debug telemetry, fake status dots, or console dumps inside player HUDs.
8. **Icon imports**: Verify every `lucide-react` icon name exists (e.g., `Headlamp` does not exist — use `Lightbulb`, `Shield`, `SkipForward`, `Wrench`, etc.).

---

## 7. Subsystem Deep Dives

### 7.1 Chess (`App.tsx`, `stockfishService.ts`, `botService.ts`, `variantAi.ts`)
- **17 Variants**: `standard`, `bomb` (`bombChess.ts`), `king-of-the-hill`, `three-check`, `fog-of-war`, `racing-kings`, `crazyhouse` (`crazyhouse.ts`), `shuffle960`, `double-960`, `no-pawns`, `cavalry-charge`, `queen-swarm`, `peasants-revolt`, `odds-pawn`, `odds-knight`, `odds-rook`, `odds-queen`.
- **12 Board Themes**, **3 Piece Sets**, **4 Animation Speeds**, **4 Victory FX**, **4 Montage Styles** (`BrilliantMontageOverlay.tsx`).
- **24 Bots** across 4 tiers + **10 Stockfish Levels** + **3 Live Coaches** (`maya`, `leo`, `elena`).
- **Content counts**: 74 puzzles (`puzzles.ts`), 26 lessons (`learnLessons.ts`), 18 opening coach lines (`openingCoach.ts`), 11 endgames (`endgames.ts`).
- **Stockfish lifecycle**: Always serialize worker searches via `requestStopAndDrain()` before starting a new evaluation so `bestmove` callbacks never bleed across positions.
- **Validation & Auto-Abuse Guard (`chessAbuseMonitor.ts`, `onlineChessService.ts`, `variants.ts`, `crazyhouse.ts`, `bombChess.ts`)**: Bomb Chess counts threefold repetition from move FEN history (since castling repair calls `chess.load()`), Racing Kings simulation and Fog of War FEN loads fail safely, Crazyhouse replay rejects out-of-pocket/illegal drops, online `submitOnlineMove` validates legality/FEN/results/clock monotonicity, `finishOnlineGame` enforces own-side resignation, active opponent draw offer, and server-elapsed timeout checks, `handleUndo` is blocked online, and repeated exploit attempts auto-file `[AUTO-ABUSE]` reports to `/feedbackReports` (highlighted in rose inside `AdminPanelModal.tsx` Inbox).
- **Lichess Live Play (`lichessService.ts`, `LichessPanel.tsx`, `LichessChatPanel.tsx`, `src/types/lichess.ts`)**:
  - Supports `GameMode = 'lichess'` via 1-click OAuth 2.0 PKCE — both on top-level web AND inside the Android APK (`Browser.open()` Custom Tabs + `dev.runson.squareeight://lichess-auth` deep link via `appUrlOpen` / `getLaunchUrl()`) — or via Personal API Token (`board:play`, `challenge:read`, `challenge:write`, works everywhere incl. iframes), with a built-in bilingual (EN/DE) 3-step guide for new players.
  - Streams `/api/stream/event` and `/api/board/game/stream/{id}` NDJSON endpoints, supports Rapid/Classical public seeks, Maia/Lichess AI 1–8, direct friend challenges, draw offers, abort/resign, claim victory on disconnect, and player chat.
  - **Fair-Play Lockout**: Eval bar, Hints, Undo, Plan Line, Live/Opening Coach arrows, silent Stockfish checks, and live Match Analysis are disabled while a Lichess game is active (`gameMode === 'lichess' && !gameResult`), unlocking Match Analysis after game end. Internal `chessElo` is untouched.
- **400 Elo Baseline & `Before Bug Fixes` Leaderboard Tab (`src/utils/elo.ts`, `src/utils/storage.ts`, `LeaderboardWorkspace.tsx`, `ChessBugFixesWorkspace.tsx`, `adminResetAllPlayersChessEloTo400`, `ensureAdminChessElo400GlobalReset`)**:
  - `DEFAULT_CHESS_ELO = 400` and `DEFAULT_TACTICAL_ELO = 400` initialize every joining player at `400` locally and on `/leaderboards/{uid}` (online opponent Elo fallback in `getPlayerElo` is also `400`). One-time `ensureEloReset400Migration()` (`squareeight_elo_reset_400_v2` + `squareeight_elo_400_cloud_uids_v2`) snapshots previous Elos first (`squareeight_prev_elos_before_400_v1` + `squareeight_prev_player_elos_v1`, with `SavedMatch.eloAfter` and legacy cache fallback), resets existing Chess & Tactical Elos to `400`, clears stale Chess leaderboard/champion caches, and forces a cloud `allowDecrease: true` sync per UID. Verified `moderateUsers` admins also automatically run `ensureAdminChessElo400GlobalReset` (`sq8_admin_chess_400_global_v2`) to archive previous cloud Elos before batch-resetting all `/leaderboards` + `/statOverrides` Chess Elos to `400` and notifying active leaderboard views via `CHESS_ELO_400_GLOBAL_SYNCED_EVENT`.
  - Inside `LeaderboardWorkspace.tsx` ONLY (not in Chess Studio or `GamesHub.tsx`), **Before Bug Fixes** appears at the top directly underneath the **Chess** category pill, rendering `ChessBugFixesWorkspace.tsx` to display **Previous Chess/Tactical/Cloud Elos** from before the 400 reset alongside the current Elo (with `getPreviousEloOverrideForNickname` pinning `nils` to `3152`), sort all public players by previous Elo descending, reset local Elos to `400`, and (for `moderateUsers` admins) batch-reset all cloud `/leaderboards` Chess Elos to `400`.

### 7.2 3D Viewport Performance Pattern (`Ski`, `Heist`, `Drift`, `Striker`, `Autobahn`)
- Detect software GL (`SwiftShader`, `llvmpipe`, `softpipe`, `Software`) and low-end mobile devices: disable `antialias`, `shadowMap`, and post-processing bloom; cap `pixelRatio` to `1`.
- Pre-allocate scratch `THREE.Vector3`/`Quaternion`/`Object3D` objects outside `requestAnimationFrame` loops.
- Use `InstancedMesh` for particle pools (snow, smoke, rain, skid marks).
- Clean up animation frames, listeners, PMREM textures, composers, and `renderer.dispose()` on unmount.

### 7.3 Autobahn Sim (`autobahn*.ts` + `AutobahnGameWorkspace.tsx`)
- **First-person cockpit only** (`cockpit.group` attached to `camera`).
- **Zero extra `THREE.PointLight`s** (use additive emissive strobe halos).
- **Zero CSS `backdrop-blur`** over the WebGL canvas.
- **Distance culling**: `drawDistSq` (`440^2` / `290^2` low-end), `wheelDistSq` (`120^2`), pre-filtered `sameRoadList`.
- **5 Roads (`autobahnWorld.ts`)**: `a8-main` (closed 3-lane Autobahn), `city-munich`, `landstrasse-b500`, `city-augsburg`, `landstrasse-garmisch`. Ground all props below terrain grade on slopes. Exits include slip aprons, `Sperrfläche` gore wedges, and 3-2-1 `Baken`.
- **5 Cars**: `kompakt`, `tourer`, `coupe`, `gt3`, `hyperion`. **5 Radio Stations**: `off`, `berlin-house`, `autobahn-synth`, `schwarzwald-lofi`, `munich-rock` (independent compressed Web Audio bus).
- **Traffic & Crash Physics (`autobahnEngine.ts`)**:
  - `ROAD_TRAFFIC_PLAN` spawns **114 civilian + 6 emergency vehicles**, scaled by `trafficDensity` (default **`90`** in engine & `storage.ts`).
  - `getVehicleMass(kind)` drives momentum exchange, `crashLatVel`, `crashYawVel`, `pitchBounce`/`rollTilt`, `crashFlash`, guardrail bounce, `vehicleHealthPct` (repaired at Tankstelle or `repairVehicle()`), AI `latVel`/`spinVel`/`wreckedTimer`, and **AI-to-AI chain-reaction wrecks**.
  - `autobahnAudio.playCrash(intensity)` reuses `crashNoiseBuf` (sub-bass thud + metallic crunch).
- **Polizei Duty Mode**:
  - 8 call kinds (`PoliceCallKind`): `pursuit`, `wrongway`, `streetrace`, `speeder`, `check`, `debris`, `pileup`, `accident`.
  - Spawns far ahead (`0.64–2.15 km` A8 / `0.32–0.96 km` branches); minimap clamps off-radar targets to the rim as directional arrows.
  - Brisk dispatch cadence (`1.6s` on start, `5–8s` between calls, `5s` after cancel).
  - Pursuits require **real rear-quarter PIT maneuvers** or boxing (`integrityPct <= 0` -> `disabled`) before `arrestPct` fills.
  - `Rettungsgasse`: traffic parts left/right automatically when blue lights are active.
- **Keybindings**: `W/S`/`↑/↓` Gas/Brake · `A/D`/`←/→` Steer · `E`/`Shift` Shift Up · `Q`/`CtrlLeft` Shift Down · `T` Auto/Manual · `L` Headlights · `H` Horn · `Z`/`[` & `X`/`]` Blinkers · `U` Enter Polizei / Toggle Lights · `G` Pull Over · `N` Request Call · `Enter` Take Exit · `P`/`Esc` Pause · `F` Fullscreen · `M` Next Radio Station.
- **HUD sync rule**: Whenever changing `AutobahnHudSnapshot` in `src/types/autobahn.ts`, update both `emitHud()` (`autobahnEngine.ts`) and `DEFAULT_HUD` (`AutobahnGameWorkspace.tsx`).

### 7.4 Dark Mode, Accent Color System & Dev SW Guard
- **System-Synced Dark Mode (`ThemeMode`: `'system' | 'light' | 'dark'`)** (`src/utils/storage.ts`, `src/index.css`, `index.html`, `src/App.tsx`):
  - Defaults to `'system'` (respects iPad/OS `prefers-color-scheme: dark`, including legacy `squareeight_prefs_v1` saves lacking `themeMode`) and updates live via `matchMedia` listener (`addEventListener` / legacy `addListener`).
  - Pre-paint `<script>` in `index.html` applies `.dark` and syncs `<meta name="theme-color">` (`#0E0E0D` / `#F7F6F2`) before first paint.
  - `src/index.css` sets `color-scheme: light/dark`, base `html`/`body` light & dark backgrounds (preventing white overscroll edges), dark `<select option>` colors, and `scrollbar-color`.
  - Quick toggles live in the global top `<header>` (accessible on every page/game), Hub toolbar, Chess sub-nav, and Footer; Preferences modal offers a 3-way **Auto / Light / Dark** switch. User toggles always work immediately and are never locked out by `forceTheme`.
- **Pixelpfad (Local-Only 2D Jump'n'Run)** (`PixelpfadGameWorkspace.tsx`, `pixelpfadEngine.ts`, `src/data/pixelpfadLevels.ts`, `src/utils/pixelpfadSprites.ts`, `src/utils/pixelpfadAudio.ts`, `src/types/pixelpfad.ts`):
  - Original German pixel-art platformer (hero **Lumo**, no copyrighted assets, intentionally excluded from `AdminControlledGameId` and `firestore.rules`; saves in `localStorage` under `squareeight_pixelpfad_v1`, `unlockedLevel` clamped `0..11`).
  - **4 worlds × 3 levels = 12 levels** with 4 milestone **Boss fights** (`1-3` *Kronen-Panzer*, `2-3` *Magma-Panzer*, `3-3` *Dünen-Koloss*, `4-3` *Frost-Titan*) and golden bridge-drop switch (`'A'`).
  - Classic yellow `?`-blocks including guaranteed **Feuer-Pilz** (`'R'`), **Eis-Pilz**, **Mega-Pilz**, **Mini-Pilz**, `berry`, `oneup`, `jump`, `magnet`, `speed`.
  - Multi-touch controls with a dedicated **Power** (`FEUER`/`EIS`) button above the always-available **DASH** button (`Shift` = Dash, `E`/`X`/`F` = Fireball/Frostball).
  - Strict sequential unlocking (`lvl.index <= progress.unlockedLevel`) and a 2-step **World Select → Level Select** picker.
- **Metro Dash 3D (Local-Only 3D Endless Subway Runner)** (`MetroDashGameWorkspace.tsx`, `src/metrodash/metroEngine.ts`, `src/metrodash/metroModels.ts`, `src/utils/metroDashAudio.ts`, `src/types/metrodash.ts`):
  - Three.js 3-lane endless runner inspired by classic subway runners (local-only, excluded from `AdminControlledGameId` and `firestore.rules`; saves in `localStorage` under `squareeight_metrodash_v1`).
  - Features a live full-screen Subway Surfers–style menu over the animated 3D world (tap anywhere or docked **Rekorde / Shop / Spielen / Skins** bar), approaching/parked trains with boarding ramps & roof running (normal jump max 1.80m cannot reach 2.65m roof — only Super-Sneakers 4.30m jump or boarding ramp), aligned 3-lane track/bogie UV rails, dual-scrolling retaining walls, overhead catenary wires above Jetpack, raised sidewalks, jump/slide/full barriers, side-swipe bounce, moving-train braking, chasing Inspector after stumble, rare track power-ups (6–8% after 45m, min 95m cooldown; `magnet`, `jetpack`, `sneakers`, `multiplier` using `createPowerUpModel`), particle bursts, procedural canvas textures, `RoomEnvironment` PMREM reflections, and software-GL pacing (`afterDraw`).
  - Built-in tabbed **Shop & Skins** (`METRO_DASH_HOVERBOARD_COST = 40`, default starting inventory `0`, no free track pickups, activated strictly by **double-click / double-tap** in-game; 5 `METRO_DASH_SKINS`: `street-emerald`, `sunset-coral`, `cobalt-rush`, `midnight-violet`, `gold-express`), keyboard (`WASD`/Arrows, `Space`, `P`/`Esc`, `F`) + mobile swipe controls, and zero `backdrop-blur` over WebGL.
- **Crown Clash 3D (Local-Only Three.js Real-Time Lane-Battler / Card Arena)** (`CrownClashGameWorkspace.tsx`, `CrownClashCardArt.tsx`, `src/engine/crownClashEngine.ts`, `src/engine/crownClashModels.ts`, `src/data/crownClashCards.ts`, `src/utils/crownClashAudio.ts`, `src/types/crownclash.ts`):
  - Clash Royale-inspired 18×32 two-bridge medieval courtyard **Three.js PBR 3D** battler (local-only, excluded from `AdminControlledGameId` and `firestore.rules`; saves in `localStorage` under `squareeight_crownclash_v1`).
  - Enhanced 3D visuals: custom shader gradient sky dome with sun disc, distant mountain/hill ring, bump-mapped brick castle walls & towers, clover/flower checkered grass & mossy stone paths, flickering bridge/bastion torches with additive glow halos, soft baked ground contact shadows (even on software GL), crystalline ice freeze shells, glowing spell/projectile halos, river lily pads, `RoomEnvironment` PMREM reflections, software-GL `afterDraw` pacing, `useFullscreen` (`F` key + header/menu buttons), and an in-battle **`3D` / `High`** camera angle toggle (no `backdrop-blur` over WebGL).
  - Features **20 playable cards** (Knight, Archers, Giant, Goblin Raiders, Musketeer, Sky Drake flying splash, Boar Rider river-jumper, Valkyrie 360° splash, Bone Horde, Iron Cannon, Fireball, Storm Zap, **P.E.K.K.A.**, **Flame Wizard**, **Sky Imps ×3**, **Lancer Prince** charge 2× damage, **Grave Witch** skeleton summoner, **Stone Golem** death-blast & Golemite split, **Arc Tesla** anti-air coil, and **Frost Nova** freeze spell), **Starter-Deck-Only Collection System** (players start with strictly the 8 cards in `DEFAULT_CROWN_CLASH_DECK`, remaining 12 cards are locked and must be drawn from chests; Wooden 42%, Silver 72%, Golden 100% guaranteed new card unlock + Gold shop chests `buyCrownClashChest`), celebratory Chest Reveal modal with fanfare and level upgrades, custom 8-card Battle Deck builder & Gold card upgrades (Lv 1–10), **4 architecturally distinct 3D Arenas** with custom sky/lighting & scaling AI rivals (`Sunlit Courtyard`: 4 wooden spectator pavilions w/ emerald-green tiled roofs and red/blue trim, east wooden cliff stairway, pale grey bridge boulders, wooden plank bridges w/ golden posts & 2 stone guardian statues; `Stone Keep`: crenellated dark-stone castle walls, 8 watchtowers, portcullis arches, iron-bound bridges & garrison props; `River Citadel`: stepped sandstone ziggurat temples, bamboo/rope bridges w/ totems, lotus lily pads, obelisks & jungle palms; `Royal Summit`: fluted white marble colonnades w/ gold-domed cupolas, crystal-gold bridges, golden royal archways, ice crystals & snow-capped peaks), Wooden/Silver/Golden chests, dynamic pocket deployment after Princess Tower falls, `2× Elixir` & Sudden Death Overtime, smart reactive AI opponent, pointer drag-and-drop or tap-to-deploy (plus `1–4` hotkeys), and procedural Web Audio SFX. Generated banner & emblem live in `/src/assets/images/crown_clash_*`.
- **Hookshot Courier Menu, Textured Skins, Web Skins, Level Editor & Speedrun Trials** (`HookshotGameWorkspace.tsx`, `HookshotLevelEditor.tsx`, `HookshotSkinPreview.tsx`, `src/utils/hookshotTextures.ts`, `src/engine/hookshotEngine.ts`, `src/engine/hookshotAudio.ts`, `src/types/hookshot.ts`):
  - **Strict Hook-Only Trigger**: Only pressing the dedicated **Hook** button (`E` / `Shift` on keyboard, `Hook` button on touch or desktop HUD) latches/releases the grapple hook; `Space` / `W` / `Up` / `Jump` strictly jumps/wall-jumps, and canvas taps no longer fire the hook.
  - **Start Menu (`Play` · `Skins` · `Shop` · `Editor`) & Coin Economy**: Live start overlay displaying equipped character & web previews, Coins balance (`coins`, `ownedOutfits`, `ownedWebs`, `selectedWebId` persisted in `squareeight_hookshot_v1`; earned on deliveries, medals, airmail parcels, and new PBs; starter 50 coins or legacy delivery conversion).
  - **9 Textured Character Skins (`HOOKSHOT_OUTFITS`)**: `emerald-courier` (twill herringbone), `amber-express` (diamond quilted puffer + aviator goggles), `harbor-cobalt` (Breton nautical stripes + captain cap), `crimson-airmail` (airmail chevron + pilot helmet), `frost-knit` (Nordic snowflake wool + pom-pom beanie & fur collar), `twilight-gold` (royal damask brocade + golden crown), `cyber-carbon` (carbon-hex & cyan circuits + visor & thruster), `magma-plate` (cracked basalt armor & lava veins + obsidian horns), `spider-hero` (Spider-Man crimson/cobalt web-weave spandex suit, spider chest emblem & full masked head with white lenses; also unlockable via XP Locker `hookshot-spider-hero`).
  - **10 Hand-Crafted Rooftop Districts, 4 Marked Speedrun Trials & 5 Medal Tiers (`HOOKSHOT_LEVELS`)**: 6 classic districts (`dawn-terraces` through `cloudbreak-spire`) plus **4 dedicated Speedrun levels** marked `isSpeedrun: true` (`skyline-marathon` 10,400px / Diamond `25.0s`, `pendulum-express` 6,600px / Diamond `13.8s`, `awning-velocity` 7,200px / Diamond `16.4s`, `obsidian-gauntlet` 8,600px / Diamond `20.5s`, ghost storage up to 1,800 samples / 90s). Medals scale through `Bronze`, `Silver`, `Gold`, **`Platinum`**, and **`Diamond`** with tight, demanding yet achievable speedrun targets (~372–450 px/s average for Diamond, no `Author` tier; legacy `'author'` saves normalize to `'diamond'`), dynamic next-target tracking in HUD/cards, and a full 5-tier target ladder in Round Summary. Workspace features `All | Districts | Speedrun` filtering and crisp `Speedrun` markers across cards, title menu, HUD, summary, and `SpeedrunLeaderboardPanel.tsx`.
  - **Interactive 2D Level Editor (`HookshotLevelEditor.tsx`)**: Place, drag-move, and corner-resize roofs, bouncy cafe awnings, crumbling ledges, grapple anchors (`bell`/`ring`/`crane`/`lantern` + lock radius), chimney updrafts, airmail parcels, hazards, spawn & goal; pan/zoom with horizontal course minimap, 20px snap grid, sky palette picker, **Mark as Speedrun** toggle, demanding 5-tier speedrun medal target auto-calc (`Bronze`–`Diamond` at ~395 px/s Diamond pace), district template cloning, JSON import/export, 1-click **Playtest** (`Back to Editor` HUD/pause/summary return), and local CRUD saved in `squareeight_hookshot_custom_levels_v1`.
  - **7 Textured Web Skins (`HOOKSHOT_WEB_SKINS`)**: `hemp-braid`, `spider-silk` (double-helix silk + radial web splat), `iron-chain` (interlocking steel/gold links), `jungle-vine` (organic vine + leaves), `frost-crystal` (glacial ice prisms), `lightning-arc` (animated crackling plasma bolt), `cyber-laser` (neon tether with sliding data chevrons). Shared Canvas2D renderers power both gameplay and live `HookshotSkinPreview` cards.
  - **iPad, Multi-Touch & Fullscreen Mode**: Bottom-corner multi-touch overlay (`Left`, `Right`, `Hook`, `Jump`) visible at all iPad widths with header **Touch On / Touch Off** toggle, per-control `pointerId` capture, `clearInputs()` on pause/blur/backgrounding, `ResizeObserver` + `orientationchange` + `visualViewport` resizing, iOS `'interrupted'` `AudioContext` recovery, and `useFullscreen` (`F` key + header/overlay/pause Fullscreen buttons expanding the playable canvas to full `100dvh`).
- **Speedrun Leaderboards (`SpeedrunLeaderboardPanel.tsx`, `src/engine/speedrunService.ts`, `/speedrunRecords/{recordId}`)**:
  - Accessible via the **Rankings | Speedruns** toggle inside `LeaderboardWorkspace.tsx`.
  - Covers 3 speedrunnable games with stage/district/circuit PBs ranked fastest ascending (`vs #1` WR delta): **Hookshot Courier** (all 10 districts with `Speedrun Trial` markers on Districts 7–10, `bestTimeSec` + Gold/Platinum/Diamond targets), **Apex GT Racing 3D** (12 circuits, `bestRaceMs`/`bestLapMs`), and **Pixelpfad** (12 levels, newly persisted `bestTimeMs` from `finishLevelComplete()`).
  - Syncs to Firestore `/speedrunRecords/{gameId}__{stageId}__{uid}` with strict rules in `firestore.rules` / `DRAFT_firestore.rules` / `firebase-blueprint.json` (Pending Owner Deploy alongside prior `leaderboards` rule updates) and falls back cleanly to local cache (`squareeight_speedrun_board_v1`).
- **Accent Color Theme System** (`src/utils/storage.ts`, `src/index.css`, `index.html`, `src/App.tsx`, `src/components/GamesHub.tsx`):
  - `AccentColor` union (`'emerald' | 'sky' | 'indigo' | 'violet' | 'rose' | 'orange' | 'amber' | 'slate'`) and `ACCENT_COLOR_PRESETS` (with `LEGACY_ACCENT_MAP` normalization in `loadPreferences()`).
  - Pre-paint `<script>` in `index.html` reads `squareeight_prefs_v1.accentColor` and sets `document.documentElement.setAttribute('data-accent', accent)` before first paint (default `'emerald'`).
  - `src/index.css` overrides `--color-emerald-50` through `--color-emerald-950` per `:root[data-accent="..."]`. Pickers live in both `App.tsx` Preferences and `GamesHub.tsx` (toolbar popover `role="dialog"` / `radiogroup`, wired via `accentColor` & `onChangeAccentColor` in a 2-column split-hero hub layout).
- **Preview & Production SW Update Stability (`index.html`, `vite.config.ts`, `src/main.tsx`)**:
  - `index.html` sets `Cache-Control: no-cache, no-store, must-revalidate` and renders a lightweight `.sq8-boot` loading shell before React mounts.
  - `vite.config.ts` disables Workbox `navigateFallback` (`null`), caches navigations with `NetworkFirst` (`html-navigation-cache`, 3s network timeout), and keeps `devOptions: { enabled: false }`.
  - `src/main.tsx` registers SW only in `import.meta.env.PROD` with a 5s loop-safe reload guard (`sq8_sw_controller_reloaded_at`) for `controllerchange` and `vite:preloadError`, plus `visibilitychange` / `online` update checks; in dev it unregisters SWs and clears `workbox`/`precache`/`html-navigation` caches.
- **Targeted Jumpscares & Live Prank Effects (`src/types/prankFx.ts`, `src/utils/prankAudio.ts`, `JumpscareOverlay.tsx`, `AdminSendPrankModal.tsx`, `adminSendPrankEffect`, `canUserAccessJumpscares`)**:
  - 24 full-screen visual + procedural Web Audio + haptic effects (`skull_666`, `shadow_eyes`, `phantom_clown`, `blood_ghost`, `weeping_doll`, `checkmate_reaper`, `watcher_eyes`, `demon_static`, `cracked_glass`, `siren_lockdown`, `spider_swarm`, `cyber_breach`, `fake_bsod`, `fake_battery`, `fake_update`, `fake_wifi`, `fake_chess_ban`, `fake_jackpot`, `matrix_rain`, `rick_wave`, `duck_invasion`, `mosquito_buzz`, `mirror_flip`, `disco_troll`) with category filter tabs (`All` / `Jumpscares` / `Pranks`) in `AdminSendPrankModal.tsx`, deliverable in real time to any specific player UID or game channel via `/playerAlerts` (`[FX:<id>]` title codec).
  - **Photorealistic Analog-Horror Upgrade (`src/assets/images/scare_*.jpg`, `src/index.css`, `src/utils/prankAudio.ts`)**: `JumpscareOverlay.tsx` ES-imports and eagerly preloads 8 dark horror photographs (`skull_666`, `shadow_eyes`/`watcher_eyes`, `phantom_clown`, `blood_ghost`, `weeping_doll`, `checkmate_reaper`, `demon_static`, `spider_swarm`) with `HorrorAtmosphere` (CRT scanlines, pulsing radial vignette `.animate-sq8-fx-vignette`, invert flash `.animate-sq8-fx-invert-flash`, aggressive lunge `.animate-sq8-fx-horror-slam`, chromatic glitch headlines `.animate-sq8-fx-chromatic`, and 1.5s delayed dismiss hint), paired with `triggerHorrorImpact()` (138Hz→24Hz sub-bass drop, WaveShaper-overdriven dissonant tritone cluster, razor bandpass hiss burst, and `DynamicsCompressorNode` limiting) across all 11 jumpscare IDs.
  - **Exclusive Owner Access**: Strictly restricted to verified Google sign-in `thongbamrungsukanya@gmail.com` (`JUMPSCARE_OWNER_EMAIL` / `canUserAccessJumpscares`), enforced in `AdminPanelModal.tsx` (Jumpscare Studio, all `Scare` / `Scare Reported` buttons, alert history `[FX:*]` filtering, and `AdminSendPrankModal`), `App.tsx` preview callbacks, `adminSendPrankEffect`, and `firestore.rules` (`playerAlerts` `[Ff][Xx]:` create guard).
  - `App.tsx` deduplicates triggered FX IDs in `sq8_consumed_prank_fx_v1` (2-minute live freshness guard) and hides FX payloads from the top notice strip.

### 7.5 Android APK Packaging Pipeline (Capacitor 7)
- **Zero-impact wrapper**: No `@capacitor/*` dependencies are stored in `package.json`, and `android/` (`*.keystore`, `*.jks`, `*.apk`) is gitignored so the AI Studio web build and `.github/workflows/deploy.yml` stay clean and untouched.
- **Files**: `capacitor.config.json` (`appId: dev.runson.squareeight`, `androidScheme: https`, `backgroundColor: #0E0E0D`, `allowMixedContent: false`, `webContentsDebuggingEnabled: false`), `scripts/configure-android.mjs` (zero-dep Node ESM script that sets `versionCode`/`versionName`, wires env-only `signingConfigs.release`, ensures `INTERNET` + `ACCESS_NETWORK_STATE` + `VIBRATE` + `hardwareAccelerated="true"` + `usesCleartextTraffic="false"` + `launchMode="singleTask"` + full `configChanges` + `dev.runson.squareeight://lichess-auth` deep-link `<intent-filter>`, patches `MainActivity.java` with `FLAG_KEEP_SCREEN_ON`, sticky immersive system bars, and `OVER_SCROLL_NEVER`, and generates `mipmap-*` launcher icons + `#1C1917` adaptive background from `public/pwa-*.png`), and `.github/workflows/build-android-apk.yml`.
- **Triggers & Signing**: Runs automatically on every `push` to `main`/`master` (moves the `latest` tag, removes stale assets, and updates the rolling **Latest** GitHub Release with `SquareEight-<version>-b<run>.apk`), `push.tags: ['v*']` (creates/updates the tag release with generated notes), GitHub `release: [published]` (attaches APK directly), and `workflow_dispatch` (optional `version_name` override; updates the `latest` release). Uses the runner's pre-installed `sdkmanager` directly (avoiding deprecated `setup-android@v3` `tools` package), runs `npm run lint`, `npm run build`, verifies `dist/index.html`, `dist/stockfish/stockfish-19-lite-single.wasm`, and `dist/assets/aistudio/grand-salon-casino_2_2765cee7.html`, then installs Capacitor 7 ephemerally (`@capacitor/core@7 @capacitor/cli@7 @capacitor/android@7 @capacitor/app@7 @capacitor/browser@7`) and compiles via Java 21 + Android SDK. If all four GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) are configured, builds a release-signed APK (enabling in-place upgrades that keep local saves); otherwise falls back cleanly to a debug-signed APK (`SquareEight-<version>-debug.apk`).
- **Mobile 3D Perf, Back Button & Haptics (`mobilePerf.ts`, `haptics.ts`, `useAndroidBackButton.ts`)**:
  - `getRecommendedPixelRatio()` caps WebGL DPR to `1.25` on mobile/APK (`1.15` Ski medium, `2` desktop, `1` software GL) and `shouldDisableHeavyPostFx()` disables `EffectComposer`/bloom on mobile/APK in `HeistViewport`, `DriftViewport`, and `SkiViewport` (`StrikerViewport`, `RefereePitchCanvas`, `VarReplayModal`, and `CrownClashEngine` also apply the DPR cap).
  - `useAndroidBackButton()` listens via `window.Capacitor.Plugins.App` inside `App.tsx` to close open modals or return to the Hub before calling `minimizeApp()`.
  - `haptics.ts` uses `navigator.vibrate` safely (no-op when unsupported) on Chess moves/captures/checks/checkmate/explosions (`sound.ts`), Autobahn crashes (`autobahnAudio.ts`), and Striker goals/saves/posts (`strikerAudio.ts`).
- **Online WebView Safety (`src/utils/appUrl.ts`)**:
  - `isNativeApp()` disables Workbox Service Worker registration in `src/main.tsx` (assets & Stockfish WASM are already bundled locally).
  - `buildAppInviteUrl()` forces multiplayer invite links in `online{Chess,Pool,Sketch,Drift}Service.ts` to use `https://squareeight.runs-on.dev/?...` instead of `https://localhost/?...`.
  - `getAppHostLabel()` reports `'android-app'` in `adminService.ts` presence & feedback writes (passes `firestore.rules` `host` length check).
  - Anonymous Guest Auth, Firestore multiplayer, chat, leaderboards, and WebRTC work natively in the APK; `signInWithGoogle()` in `src/firebase.ts` throws a clear user-facing message inside native WebViews because Google blocks OAuth popups there.

---

## 8. Editing Checklist & Mandatory Doc Sync

1. **Always read `AGENTS.md` and `SQUARE_EIGHT_DOCUMENTATION.txt` before starting work** to catch external changes and stay aligned with current architecture.
2. Inspect only the target files/lines (`grep` first on large files).
3. Keep types, `DEFAULT_HUD` defaults, `storage.ts`, and `arcadeProgress.ts` in sync.
4. If editing `firestore.rules`, check `firebase-blueprint.json` and run `npx eslint firestore.rules` and deploy rules.
5. Run `npm run lint` and `npm run build` together before finishing (both must exit `0`).
6. **Always update both `AGENTS.md` and `SQUARE_EIGHT_DOCUMENTATION.txt` after finishing changes.**
7. Keep user-facing summaries concise (2–3 plain-language sentences unless technical detail is requested).
