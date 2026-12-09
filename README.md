# Gym Backend

NestJS API for the gym workout and nutrition planning app.

## Shared product requirements

The product direction for roles, gyms, trainers, user accounts, guest access,
and subscription tiers is documented in
[`gym-app/docs/PRODUCT_REQUIREMENTS.md`](https://github.com/cargarn/gym-app/blob/main/docs/PRODUCT_REQUIREMENTS.md).
Consult it before changing backend authorization, the Prisma schema, or API
contracts. It records unresolved decisions separately from confirmed
requirements. When both repositories are checked out side by side, the local
document is `../gym-app/docs/PRODUCT_REQUIREMENTS.md`.

## Stack

- TypeScript and NestJS
- PostgreSQL with Prisma ORM
- REST API with OpenAPI documentation
- pnpm

See [Backend architecture and development](docs/ARCHITECTURE.md) for the
module structure, request and authorization flows, data model overview, and
build workflow.

## Development

```sh
pnpm install
cp .env.example .env
pnpm start:dev
```

The API listens on port `3000` by default. `ConfigModule` loads `.env` at
startup; set `DATABASE_URL` before starting the API, validating the Prisma
schema, or running migrations.

- Liveness endpoint: `GET /api/v1/health`
- Database readiness endpoint: `GET /api/v1/health/ready`
- OpenAPI UI: `/api/docs`
- OpenAPI JSON: `/api/docs-json`
- Optional Google sign-in for individual accounts requires `GOOGLE_CLIENT_ID`.
- SuperAdmin password bootstrap requires `SUPERADMIN_BOOTSTRAP_EMAIL` and
  `SUPERADMIN_BOOTSTRAP_PASSWORD`.
- Credentialed browser requests are allowed from `FRONTEND_ORIGINS`, a
  comma-separated list that defaults to `http://localhost:5173`.

Google sign-in validates an ID token server-side and issues an HTTP-only
session cookie for individual accounts; the SuperAdmin cannot use Google
sign-in. Set `GOOGLE_CLIENT_ID` to the OAuth client ID used by the frontend
when that sign-in experience is enabled. The frontend origin must be listed in
`FRONTEND_ORIGINS`.

Authentication and administration endpoints:

- `POST /api/v1/auth/password` authenticates the manually provisioned
  SuperAdmin and sets an HTTP-only session cookie.
- `POST /api/v1/auth/google` optionally authenticates an individual account
  from a verified Google ID token.
- `POST /api/v1/auth/invitations/accept` accepts a one-time gym invitation and
  sets the invitee's password.
- `GET /api/v1/auth/me` returns the signed-in user, tier, platform roles, and
  gym memberships.
- `POST /api/v1/auth/logout` revokes the current session.
- `GET /api/v1/admin/gyms` and `GET /api/v1/admin/users` list platform records;
  SuperAdmin only.
- `POST /api/v1/admin/gyms` creates a gym; SuperAdmin only.
- `PATCH /api/v1/admin/users/:userId/tier` changes a user's tier; SuperAdmin
  only.
- `POST /api/v1/admin/gyms/:gymId/invitations` provisions a gym manager,
  trainer, or member. SuperAdmin may invite any gym role; gym managers may
  invite trainers and members; trainers may invite members. For new accounts,
  the endpoint returns the one-time token for the administration interface to
  copy into a link. The API does not send invitation email.
- `GET /api/v1/workout-plans/mine` and `POST /api/v1/workout-plans/mine`
  list/create the signed-in user's standalone workout routines.
- `POST /api/v1/workout-plans/:planId/sessions/:sessionId/completions` records
  a completion for the owner's standalone routine.

To export the OpenAPI contract without starting the API or connecting to the
database, run:

```sh
pnpm api:export > ../gym-app/src/api/openapi.json
```

Then regenerate the frontend types from the `gym-app` repository with
`pnpm exec openapi-typescript src/api/openapi.json -o src/api/schema.d.ts`.
Alternatively, run `pnpm api:update` in the frontend while the backend is
running.

To bootstrap the one platform SuperAdmin, set
`SUPERADMIN_BOOTSTRAP_EMAIL` and `SUPERADMIN_BOOTSTRAP_PASSWORD` in the
backend environment and run:

```sh
pnpm auth:bootstrap-superadmin
```

The password must contain 12–128 characters and is stored only as a
memory-hard password hash. The command refuses to assign the SuperAdmin role
to a second account. Remove both bootstrap variables from the environment
after provisioning the account.

The liveness endpoint does not query the database. The readiness endpoint runs
a lightweight database query and returns `503` if the database is unavailable.

## Database

The initial Prisma schema is in `prisma/schema.prisma`. It models gym
memberships and roles, versioned workout and nutrition plans, member
assignments, workout completions, and plan-change requests. Assignments point
to specific plan versions so template edits do not silently change a member's
plan.

### Supabase

This API connects to Supabase's PostgreSQL database through Prisma; it does not
need a Supabase API key or the Supabase JavaScript client. In the Supabase
Dashboard, open your project and select **Connect**, then copy the **Session
pooler** connection string (port `5432`) into `DATABASE_URL` in your local
`.env`. The pooler works for both the running API and Prisma migrations. Keep
the database password private; URL-encode special characters in it if needed.
Never commit `.env` or use a Supabase `service_role` key as a database
credential.

After setting the URL, apply the checked-in migrations with:

```sh
pnpm exec prisma migrate deploy
```

The checked-in product and manual-SuperAdmin migrations have not been applied
to or verified against a deployment database. Before applying them to
Supabase, verify the target project, review the migrations and their
legacy-data backfills, and take an appropriate backup.

Do not run the demo seed against Supabase: it intentionally only permits local
development databases.

```sh
pnpm db:validate
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm db:studio
```

`db:migrate`, `db:seed`, and `db:studio` require a reachable PostgreSQL
database. The seed command requires `SEED_LOCAL_DATA=true` and refuses to run
against non-local database hosts or when `NODE_ENV=production`.

`pnpm db:studio` opens Prisma Studio. Open the printed local URL (usually
`http://localhost:5555`) to browse and edit tables. Use Studio only with local
development data; it is not part of the deployed API.

For SQL access, connect with `psql -h localhost -U gym_app -d gym_app`. Useful
queries include:

```sql
SELECT name, slug FROM "Gym";
SELECT email, "displayName" FROM "User";
SELECT status, "assignedAt" FROM "WorkoutPlanAssignment";
SELECT status, "createdAt" FROM "WorkoutPlanChangeRequest";
```

The seed creates a demo gym and synthetic admin, trainer, and member records,
plus sample workout and nutrition plans, assignments, a workout completion,
and an open plan-change request. The sample accounts have no passwords or
authentication configured; do not treat them as login credentials.

## Checks

```sh
pnpm test
pnpm test:e2e
pnpm build
pnpm lint
```