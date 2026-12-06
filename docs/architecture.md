# GameVault — SOA Architecture & Technical Documentation

## 1. Architectural Overview
GameVault is built as a **modular SOA-oriented monolithic backend** (Node.js + Express + TypeScript), paired with a **standalone Angular 19 SPA** and a **relational MySQL 8 database** (with an automatic `sql.js` embedded SQL adapter when no MySQL server is attached in preview sandboxes).

### Logical Services
1. **Authentication Service (`AuthService`)**: Registration, bcrypt password hashing, JWT issuance/verification, and HMAC-signed anti-CSRF state tokens for Steam OpenID linking.
2. **User Service (`UserService`)**: User profile management, currency/visibility preferences, user-level statistics, and cascading account deletion.
3. **Platform Integration Service (`PlatformIntegrationService`, `SteamService`, `EpicService`)**: Coordinates external account connections, normalizes platform payloads into the shared `GameImport` contract, and logs `sync_history`.
4. **Game Catalog Service (`GameCatalogService`, `RawgClient`)**: Maintains canonical game entries, links platform external IDs (`game_platform_ids`), enriches metadata via RAWG or Steam appdetails, and supports manual metadata overrides.
5. **Library Service (`LibraryService`)**: Manages `user_games` ownership records, unified filtering/sorting/pagination, Epic CSV/JSON preview & confirm imports, and duplicate resolution.
6. **Duplicate Detection Service (`DuplicateMatcherService`)**: Performs edition-aware title normalization and multi-stage matching (exact external ID → normalized base title + edition tag → fuzzy suggestions).
7. **Analytics Service (`AnalyticsService`)**: Computes collection overview, playtime distributions, genre breakdowns, platform comparisons, and backlog analytics directly from database records.
8. **Pricing & Wishlist Services (`PricingService`, `WishlistService`)**: Caches CheapShark storefront prices, converts currencies via Frankfurter ECB rates (clearly labeled as estimates), distinguishes market/retail/actual spending, and evaluates wishlist target prices.

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
    Angular[Angular 19 SPA] -->|REST JSON + JWT| Express[Express REST API Gateway]
    Express --> Auth[Auth Service]
    Express --> User[User Service]
    Express --> Platform[Platform Integration Service]
    Express --> Catalog[Game Catalog Service]
    Express --> Library[Library Service]
    Express --> Analytics[Analytics Service]
    Express --> Pricing[Pricing Service]
    Express --> Wishlist[Wishlist Service]

    Platform --> Steam[SteamService]
    Platform --> Epic[EpicService]
    Steam --> SteamWeb[Steam OpenID & Web API]
    Catalog --> RAWG[RAWG API]
    Pricing --> CheapShark[CheapShark API]
    Pricing --> Frankfurter[Frankfurter ECB API]

    Auth & User & Catalog & Library & Analytics & Pricing & Wishlist --> Repos[Repositories / Transactions]
    Repos --> MySQL[(MySQL 8 / Embedded SQL Fallback)]
```

---

## 3. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ LINKED_ACCOUNTS : has
    PLATFORMS ||--o{ LINKED_ACCOUNTS : hosts
    USERS ||--o{ USER_GAMES : owns
    PLATFORMS ||--o{ USER_GAMES : storefront
    GAMES ||--o{ USER_GAMES : canonical
    GAMES ||--o{ GAME_PLATFORM_IDS : maps
    PLATFORMS ||--o{ GAME_PLATFORM_IDS : identifies
    GAMES ||--o{ GAME_PRICES : caches
    USERS ||--o{ WISHLIST : tracks
    GAMES ||--o{ WISHLIST : targets
    GAMES ||--o{ GAME_ACHIEVEMENTS : defines
    USERS ||--o{ USER_ACHIEVEMENTS : earns
    GAME_ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : records
    USERS ||--o{ SYNC_HISTORY : audits
    PLATFORMS ||--o{ SYNC_HISTORY : logs
```

---

## 4. Steam OpenID Authentication Sequence

```mermaid
sequenceDiagram
    actor User
    participant Angular
    participant Express
    participant SteamOpenID
    participant MySQL

    User->>Angular: Click "Connect Steam via OpenID"
    Angular->>Express: GET /api/auth/steam (Bearer JWT)
    Express-->>Angular: { url: steamcommunity.com/openid/login?...state=HMAC }
    Angular->>SteamOpenID: Open popup directly to Steam OpenID
    User->>SteamOpenID: Authenticate on Steam
    SteamOpenID-->>Express: GET /api/auth/steam/callback?openid.*&state=HMAC
    Express->>Express: Verify HMAC state -> extract userId
    Express->>SteamOpenID: POST openid.mode=check_authentication
    SteamOpenID-->>Express: is_valid:true
    Express->>MySQL: Upsert linked_accounts (SteamID64)
    Express-->>Angular: HTML postMessage({ type: 'STEAM_AUTH_SUCCESS' })
```

---

## 5. Steam Library Synchronization Sequence

```mermaid
sequenceDiagram
    actor User
    participant Angular
    participant PlatformSvc
    participant SteamAPI
    participant LibrarySvc
    participant MySQL

    User->>Angular: Click "Sync Steam Library"
    Angular->>PlatformSvc: POST /api/platforms/steam/sync
    PlatformSvc->>MySQL: Create sync_history (in_progress)
    PlatformSvc->>SteamAPI: GetOwnedGames(steamId)
    SteamAPI-->>PlatformSvc: Owned games + playtime
    PlatformSvc->>PlatformSvc: SteamService.normalizeEntry -> GameImport[]
    PlatformSvc->>LibrarySvc: importNormalizedBatch(userId, 'steam', items)
    LibrarySvc->>MySQL: Transaction: upsert games, game_platform_ids, user_games
    PlatformSvc->>MySQL: Update sync_history (success) & last_synced_at
    PlatformSvc-->>Angular: { gamesImported, gamesUpdated }
```

---

## 6. Epic Manual / CSV / JSON Import Sequence

```mermaid
sequenceDiagram
    actor User
    participant Angular
    participant LibrarySvc
    participant EpicParser
    participant MySQL

    User->>Angular: Upload CSV/JSON file
    Angular->>LibrarySvc: POST /api/library/import/epic/preview (multipart)
    LibrarySvc->>EpicParser: Parse CSV/JSON -> GameImport[] (null playtime if absent)
    LibrarySvc->>MySQL: Query catalog for exact/fuzzy matches
    LibrarySvc-->>Angular: Preview list with match status
    User->>Angular: Edit titles / remove rows / confirm
    Angular->>LibrarySvc: POST /api/library/import/epic
    LibrarySvc->>MySQL: Transaction: upsert games, game_platform_ids, user_games, sync_history
    LibrarySvc-->>Angular: { imported, updated }
```

---

## 7. Duplicate Detection Workflow

```mermaid
flowchart TD
    A[Incoming GameImport] --> B{Exact platform + externalId in game_platform_ids?}
    B -- Yes --> C[Reuse Canonical Game ID]
    B -- No --> D[Normalize title & extract edition_tag]
    D --> E{Exact normalized_title + edition_tag in games?}
    E -- Yes --> F[Link platform ID to existing Canonical Game]
    E -- No --> G[Create new Canonical Game + link platform ID]
    C & F & G --> H[DuplicateMatcherService scans user_games]
    H --> I{Owned on > 1 platform?}
    I -- Yes --> J[Report Confirmed Cross-Platform Duplicate]
    I -- No --> K{Fuzzy title similarity >= 0.78 across platforms?}
    K -- Yes --> L[Surface in Manual Review Queue with Edition Warning]
```
