# Gym Backend

NestJS API for the gym workout and nutrition planning app.

## Stack

- TypeScript and NestJS
- PostgreSQL with Prisma ORM
- REST API with OpenAPI documentation
- pnpm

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