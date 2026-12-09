# Backend architecture and development

This document explains how the backend is structured, how an HTTP request
flows through it, and how to build and extend the API. It describes the
current implementation, not the complete product roadmap.

## System architecture

The backend is a REST API. It owns authentication, authorization, business
rules, and persistent data. The frontend is a separate application and
consumes the API over HTTP.

```mermaid
flowchart LR
    Browser["Frontend / browser"]
    API["NestJS API<br/>/api/v1"]
    Guards["Global request guards<br/>session + origin"]
    Modules["Feature modules<br/>auth · admin · workouts · health"]
    Prisma["PrismaService<br/>Prisma Client + pg adapter"]
    DB[("PostgreSQL")]
    Google["Google Identity"]
    Docs["Swagger UI / OpenAPI"]

    Browser -->|"HTTPS / JSON<br/>HTTP-only session cookie"| API
    API --> Guards
    Guards --> Modules
    Modules --> Prisma
    Prisma --> DB
    Modules -->|"verify ID token"| Google
    API -. "describes API" .-> Docs
    Docs -. "interactive API reference" .-> Browser
```

In the current implementation, feature modules provide password-based
SuperAdmin access, optional Google sign-in for individuals, invitation-based
gym account provisioning, session management, SuperAdmin actions, user-owned
standalone workout routines, and health checks. Trainer-managed workout and
nutrition workflows are not implemented yet.

## Application composition

`src/main.ts` is the application entry point. It creates the NestJS app,
configures cookie parsing and credentialed CORS, installs request validation,
sets the `/api/v1` prefix, registers Swagger at `/api/docs`, and starts the
HTTP server. The OpenAPI JSON is available at `/api/docs-json`.

`src/app.module.ts` composes the application from feature modules:

| Module | Responsibility |
| --- | --- |
| `AuthModule` | Password and optional Google sign-in, invitation acceptance, session lifecycle, and global session/origin guards. |
| `AdminModule` | SuperAdmin gym/user administration and role-scoped gym account invitations. |
| `WorkoutPlansModule` | An authenticated user's standalone workout routines and completions. |
| `PrismaModule` | Shared database client and PostgreSQL connection. |
| `HealthController` | Public liveness and database-readiness endpoints. |

Each feature keeps its controller, providers, DTOs, and tests close together.
Controllers define HTTP routes and delegate business/data operations to
providers or `PrismaService`. DTOs validate incoming request bodies; database
models and relations are defined in `prisma/schema.prisma`.

## Request and authorization flow

```mermaid
sequenceDiagram
    participant Client as Frontend
    participant Nest as NestJS
    participant Guards as Global guards
    participant Feature as Feature guard/controller
    participant DB as PostgreSQL

    Client->>Nest: HTTP request (optional session cookie)
    Nest->>Guards: Check origin and session policy
    Guards->>DB: Look up hashed session token for protected routes
    DB-->>Guards: Session and user roles / memberships
    Guards-->>Nest: Allow request and attach user (or reject)
    Nest->>Feature: Run route-specific authorization and controller
    Feature->>DB: Read/write data with Prisma
    DB-->>Feature: Result
    Feature-->>Client: HTTP response
```

The global `SessionAuthGuard` protects routes by default. Routes that are
intentionally public use the `@Public()` decorator. Password sign-in, optional
Google sign-in, and invitation acceptance are public; `/auth/me`, logout,
administration, and personal workout routes require a valid session. Session
tokens are random values held in an HTTP-only cookie;
the database stores only their SHA-256 hashes. In production the cookie uses
the `__Host-` prefix and the `Secure` attribute.

The global `RequestOriginGuard` checks non-read methods against
`FRONTEND_ORIGINS` when an `Origin` header is present; `GET`, `HEAD`, and
`OPTIONS` bypass this check. CORS is separately configured to allow
credentials only from the configured origins. The SuperAdmin guard protects
the current admin routes. Authorization must remain enforced by the API;
frontend role checks are not a security boundary.

## Data model overview

The Prisma schema is the source of truth for the relational model. This
diagram highlights important ownership relationships; it is not a complete
ERD.

```mermaid
erDiagram
    User ||--o{ Membership : joins
    Gym ||--o{ Membership : has
    Membership ||--o{ MembershipRoleGrant : receives
    User ||--o{ AuthIdentity : signs_in_with
    User ||--o{ AuthSession : owns
    User ||--o{ PlatformRoleGrant : may_have
    User ||--o{ WorkoutPlan : authors
    Gym o|--o{ WorkoutPlan : scopes
    WorkoutPlan ||--|{ WorkoutPlanVersion : versions
    WorkoutPlanVersion ||--|{ WorkoutSession : contains
    WorkoutSession ||--o{ WorkoutExercise : contains
    User ||--o{ WorkoutCompletion : records
    WorkoutSession ||--o{ WorkoutCompletion : completed_as
```

Platform roles, gym membership roles, and user tiers are separate concepts.
Workout plans can be owned by a user without a gym; gym-associated plans are
scoped to a creator membership. The schema also includes versioned
trainer-assigned workout and nutrition plan structures, though their API
workflows are not yet implemented.

Schema changes should be made in `prisma/schema.prisma`, followed by Prisma
formatting, validation, client generation, and a reviewed migration. Existing
data migrations and deployment targets require special care; read the
[database notes in the README](../README.md#database) before applying a
migration to a non-local database.

## Repository map

```text
src/
  admin/                 SuperAdmin routes, guard, and DTOs
  auth/                  Password/Google auth, invitations, sessions, guards, and DTOs
  generated/prisma/      Generated Prisma client (do not hand-edit)
  prisma/                Shared Prisma module and service
  workout-plans/         Personal workout routes and DTOs
  app.module.ts          Root module composition
  health.controller.ts   Liveness/readiness routes
  main.ts                HTTP app configuration and bootstrap
prisma/
  migrations/            Versioned database migrations
  schema.prisma          Database model and relations
  seed.ts                Guarded local development seed
  bootstrap-superadmin.ts One-time SuperAdmin bootstrap command
scripts/
  export-openapi.ts      Export OpenAPI without starting API/DB
test/
  app.e2e-spec.ts        HTTP-level end-to-end tests
```

## Build, run, and verify

Install dependencies and configure the environment using the
[README setup instructions](../README.md#development). The API expects
`DATABASE_URL`; optional individual-user Google sign-in additionally needs
`GOOGLE_CLIENT_ID`. Bootstrapping the SuperAdmin uses
`SUPERADMIN_BOOTSTRAP_EMAIL` and `SUPERADMIN_BOOTSTRAP_PASSWORD`.
`FRONTEND_ORIGINS` is a comma-separated list of browser origins allowed to
make credentialed requests.

```sh
pnpm db:validate
pnpm db:generate
pnpm build
pnpm start:dev
```

`pnpm build` compiles the NestJS/TypeScript application into `dist/`.
`pnpm start:dev` runs the API in development mode. Database migrations are
managed separately from application builds:

```sh
pnpm db:migrate       # Development migration; needs a local database
pnpm exec prisma migrate deploy  # Apply checked-in migrations to a target
```

Before deploying a migration, verify the target database and inspect the SQL
and data backfills. Do not treat `build` as a migration or run the demo seed
against production data.

Run the checks relevant to backend changes:

```sh
pnpm test
pnpm test:e2e
pnpm lint
pnpm build
```

Unit tests sit beside source files. End-to-end tests exercise HTTP routes
under `test/`. The backend's OpenAPI export can be generated without a live
database using `pnpm api:export`; see the README's
[frontend contract instructions](../README.md#initial-api-endpoints).

## Visual inspection

The backend does not include a custom admin dashboard, so code structure and
request flows are documented here with Mermaid diagrams rather than
screenshots of an application UI. When the API is running, Swagger UI at
[`http://localhost:3000/api/docs`](http://localhost:3000/api/docs) provides an
interactive view of the HTTP contract. When a local database is available,
`pnpm db:studio` opens Prisma Studio for browsing local tables and relations.
Use synthetic local data in Studio; it is not an operational console for
production.
