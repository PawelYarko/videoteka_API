# mediateka-api

REST API for a personal list of books, movies, series and games. Node.js runs the TypeScript directly; there is no build step. Each module is layered router → controller → service → Prisma (`src/auth/`, `src/media/`).

## Docs

- `PRD.md`: read before you change behavior that users see: endpoints, validation, the completion rule, sessions, or anything listed there as an open question.
- `ROADMAP.md`: read before you choose or start the next task.
- `specs/`: read the feature's spec before you build or change that feature.
- `docs/openapi.yaml`: describes every endpoint. Change it in the same change as the endpoint: `npm test` fails when the endpoints in the code and in the description differ, but it does not compare fields, so update those yourself.

## Reuse before you write

Extend these instead of writing new ones.

Middleware and helpers:

- `validate({ body, query, params })` in `src/middleware/validate.ts`: the only place a route parses input. The parsed body replaces `req.body`. The parsed query and params go to `res.locals.query` and `res.locals.params`, because `req.query` is read-only in Express 5. Type them with `Response<unknown, Locals>`, as `src/media/media.controller.ts` does.
- `authenticate` and `getAuthUser(res)` in `src/middleware/authenticate.ts`: protect a route, then read the user in the controller.
- `readSessionToken`, `setSessionCookie`, `clearSessionCookie` in `src/middleware/authenticate.ts`: all session cookie handling.
- `hashToken` in `src/helpers/hash-token.ts`: the database stores SHA-256 hashes of session tokens, never the tokens.
- `errorHandler` in `src/middleware/error-handler.ts`: the one place that shapes error JSON. Throw a `ZodError` (400 with `errors`) or `createError(status, message)` from `http-errors`; the handler does the rest.
- `applyCompletionRule` in `src/media/completion-rule.ts`: every write of `status`, `rating` or `completedAt` goes through it.
- `prisma` in `src/db/prisma.ts`: the single Prisma client.
- `env` in `src/config/env.ts`: read configuration from it, and add new variables to its schema and to `.env.example`.

Schemas:

- `src/auth/auth.schema.ts`: `registerSchema`, `loginSchema`.
- `src/media/media.schema.ts`: `mediaTypeSchema`, `mediaStatusSchema`, `mediaSortSchema`, `ratingSchema`, `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`, and their inferred types.
- Build enum schemas for values stored in the database from the generated Prisma enums (`z.enum(MediaStatus)`), so the database stays the single source of truth.

## Checks

Run all three after a change. They read files and change nothing.

```sh
npm run lint
npm run typecheck
npm run format:check
```

## Traps

- Use the `.ts` extension in relative imports, including `../../generated/prisma/enums.ts`. `tsconfig.json` has `erasableSyntaxOnly`, so use type-only syntax: union types and `as const` objects instead of TypeScript `enum`, `namespace` and parameter properties.
- The Prisma client lives in `generated/prisma/` and is gitignored. After a change to `prisma/schema.prisma`, it is stale until `prisma generate` runs.
- Express 5 forwards rejected promises to `errorHandler`. Let async handlers throw.
- Scope every media query by `userId` in the `where` clause. An item of another user returns 404, the same as a missing one.
- Request bodies use `z.strictObject`, so unknown keys are a 400. The list query uses `z.object`, so unknown query parameters are dropped.
- A business-rule violation is thrown as a `ZodError` with a field `path`, so the client gets the same 400 shape as for a validation error.
- `npm test` deletes `test.db` and applies the migrations to it (`vitest.global-setup.ts`). Test files run one at a time because they share that database.
- `npm run db:reset` deletes all data in `dev.db`. Prisma stops it when an AI agent runs it, so ask the user first. The seed uses `create`, so it runs only on an empty database.
