# Auth Flow — Sequence Diagrams

## Registered User Flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js App
    participant DB as PostgreSQL
    participant WS as WebSocket Server

    Note over B,DB: Registration
    B->>N: POST /api/auth/register<br/>{email, password, displayName}
    N->>N: Validate (Zod schema)
    N->>N: Hash password (bcrypt)
    N->>DB: INSERT User
    DB-->>N: User created
    N-->>B: 201 Created

    Note over B,DB: Login
    B->>N: POST /api/auth/[...nextauth]<br/>{email, password}
    N->>DB: SELECT User WHERE email
    DB-->>N: User record
    N->>N: bcrypt.compare(password, hash)
    N->>N: Sign JWT {id, email, name}
    N-->>B: Set-Cookie: authjs.session-token=JWT

    Note over B,WS: WebSocket Connection
    B->>WS: WS connect (Cookie: authjs.session-token)
    WS->>WS: Validate origin
    WS->>WS: Check connection limit (5/IP)
    WS->>WS: Decode JWT (NEXTAUTH_SECRET)
    WS-->>B: system:connected {playerId, displayName}

    Note over B,N: Protected API Call
    B->>N: GET /api/profile (Cookie: authjs.session-token)
    N->>N: getServerSession() — decode JWT
    N->>DB: Query user data
    DB-->>N: User + stats
    N-->>B: 200 {profile data}
```

## Anonymous User Flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js App
    participant R as Redis
    participant WS as WebSocket Server

    Note over B,R: Anonymous Session Creation
    B->>N: POST /api/auth/anonymous<br/>{displayName}
    N->>N: Generate secret session ID and public player ID (UUIDs)
    N->>R: SET session:{id} {playerId, displayName, createdAt}
    R-->>N: OK
    N-->>B: Set-Cookie: pong-anon-session=sessionId

    Note over B,WS: WebSocket Connection
    B->>WS: WS connect (Cookie: pong-anon-session)
    WS->>WS: Validate origin
    WS->>WS: Check connection limit
    WS->>WS: JWT decode fails (no auth cookie)
    WS->>R: GET session:{sessionId}
    R-->>WS: {playerId, displayName, createdAt}
    WS-->>B: system:connected {playerId, displayName, isAnonymous: true}
```

## Password Reset Flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js App
    participant DB as PostgreSQL

    B->>N: POST /api/auth/forgot-password<br/>{email}
    N->>DB: Check user exists
    N->>N: Generate reset token
    N->>DB: INSERT PasswordResetToken<br/>{email, token, expiresAt}
    N-->>B: 200 (always, even if email not found)

    Note over B,N: User clicks reset link
    B->>N: POST /api/auth/reset-password<br/>{token, newPassword}
    N->>DB: SELECT PasswordResetToken WHERE token
    N->>N: Check not expired, not used
    N->>N: Hash new password (bcrypt)
    N->>DB: UPDATE User SET passwordHash
    N->>DB: UPDATE PasswordResetToken SET usedAt
    N-->>B: 200 Password reset successful
```

## Auth Decision Summary

| Aspect | Decision |
|--------|----------|
| **Provider** | NextAuth v5 Credentials (email/password) |
| **Session strategy** | JWT (not database sessions) |
| **Password hashing** | bcrypt (constant-time compare) |
| **Cookie** | httpOnly, SameSite=Lax |
| **WS auth** | Decode same JWT from cookie using shared secret |
| **Anonymous** | Redis session with UUID, separate cookie |
| **Timing attack prevention** | Dummy hash comparison when user not found |
