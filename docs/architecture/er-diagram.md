# Entity-Relationship Diagram

Database schema for the Pong Multiplayer application (PostgreSQL 16, Prisma ORM).

```mermaid
erDiagram
    User ||--o{ MatchPlayer : "plays in"
    Match ||--|{ MatchPlayer : "has"
    Match ||--o{ MatchRound : "has"

    User {
        string id PK "cuid"
        string email UK "unique, lowercase"
        string passwordHash "bcrypt"
        string displayName
        string paddleColor "nullable"
        datetime createdAt
        datetime updatedAt
    }

    Match {
        string id PK "cuid"
        enum status "WAITING | PLAYING | FINISHED | ABANDONED"
        int scoreLimit "default 11"
        string gameMode "nullable (1v1, 2v2, polygon)"
        datetime createdAt
        datetime startedAt "nullable"
        datetime endedAt "nullable"
        int totalRallies
        int durationMs
    }

    MatchPlayer {
        string id PK "cuid"
        string matchId FK
        string userId FK "nullable (null for anonymous)"
        string guestId "nullable (anonymous player ID)"
        string displayName
        int score
        boolean isWinner
    }

    MatchRound {
        string id PK "cuid"
        string matchId FK
        int roundNumber
        int rallies
        int durationMs
        string scorerSide "left | right"
    }

    PasswordResetToken {
        string id PK "cuid"
        string email
        string token UK "unique"
        datetime expiresAt
        datetime usedAt "nullable"
        datetime createdAt
    }
```

## Tables

| Table | Purpose | Key Relations |
|-------|---------|---------------|
| **User** | Registered player accounts | 1:N with MatchPlayer |
| **Match** | Completed game records | 1:N with MatchPlayer, 1:N with MatchRound |
| **MatchPlayer** | Player participation in a match | N:1 with Match, N:1 with User (optional) |
| **MatchRound** | Per-round statistics within a match | N:1 with Match (cascade delete) |
| **PasswordResetToken** | Time-limited password reset tokens | Standalone (linked by email) |

## Indexes

| Table | Index | Purpose |
|-------|-------|---------|
| Match | `status` | Filter by game status |
| Match | `createdAt` | Sort by creation time |
| Match | `gameMode` | Filter leaderboard by mode |
| MatchPlayer | `matchId` | Join with Match |
| MatchPlayer | `(userId, isWinner)` | Composite index for leaderboard queries |
| MatchPlayer | `guestId` | Lookup anonymous player matches |
| PasswordResetToken | `token` | Token lookup |
| PasswordResetToken | `email` | Find tokens by email |

## Notes

- **Anonymous players**: `userId` is null, identified by `guestId` (UUID assigned at WS connection)
- **Cascade deletes**: MatchPlayer and MatchRound cascade on Match deletion
- **User deletion**: MatchPlayer.userId set to null (SetNull) — match history preserved
- **Prisma adapter**: `@prisma/adapter-pg` with native `pg` Pool (not default Prisma query engine)
