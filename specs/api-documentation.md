# API documentation

ROADMAP task: "API documentation". Behavior comes from `PRD.md` and from decisions the user confirmed on 2026-12-27.

## Goal

A person who calls the API can read what every endpoint accepts and returns, and can try the endpoints from a browser page, without reading the code. The description stays true to the code: when an endpoint changes, its description changes with it.

## Done when

Pages:

- `GET /docs` redirects to `/docs/`, which shows a Swagger UI page. The redirect stays on this server.
- `GET /docs/openapi.yaml` returns the OpenAPI description, stored in `docs/openapi.yaml`.
- Both work without login, in every environment, `production` included.

Trying requests:

- "Try it out" sends real requests to the same server that served the page.
- A user logs in with `POST /auth/login` on the page. After that, requests to protected endpoints succeed with no extra step: the browser keeps the `session` cookie. The page has no field for a token.

Content:

- Every endpoint of the API is described: `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/me`, and the `/media` endpoints.
- Each endpoint lists every status code it really returns, with its body.
- Error bodies have two shapes: a 400 is `{ message, errors }`, where `errors` maps a field to a list of messages; every other error is `{ message }`.
- The 500 response is described once and shared by all endpoints.
- A 400 for a malformed JSON body, a 413 for a body over 100 kB, and a 415 for an unsupported charset or `Content-Encoding` are listed only on endpoints that take a body.
- The 404 for an unknown path is not described.
- `/docs` and `/docs/openapi.yaml` are not described: they are not part of the API.
- Business rules from `PRD.md` are described in text next to the field they constrain and next to the 400 response. Example: a rating is allowed only for a `completed` item.
- Behavior that `PRD.md` lists as an open question is described as it works today, with no "may change" note.
- All text in the description is in English.

Staying in sync:

- `npm test` fails when an endpoint exists in the code but not in `docs/openapi.yaml`, or in `docs/openapi.yaml` but not in the code. This holds for routes on the app itself and in routers at any depth. `/docs` and `/docs/openapi.yaml` do not count as endpoints here.
- `npm test` fails when `docs/openapi.yaml` is not a valid OpenAPI description.
- Fields and schemas are not compared with the code by any check; code review covers them.
- `CLAUDE.md` has a rule to update `docs/openapi.yaml` in the same change as the endpoint.

## Edge cases

- `production` over plain HTTP: the `session` cookie is `secure`, so login through the page does not keep a session. The page and the description still open. Over HTTPS, login works.
- A protected endpoint tried before login returns 401, and the description lists that 401.
- An item of another user returns 404, the same as a missing item (`PRD.md` rule 4). The description does not tell the two apart.
- A malformed, too large or wrongly encoded JSON body sent to an endpoint without a body, such as `GET /auth/me`, still returns 400, 413 or 415, but the description of that endpoint does not list it.
- `POST /auth/logout` on the page ends only the current session (`PRD.md` rule 3); later protected requests from the page return 401.

## Out of scope

- Any change to how existing endpoints behave.
- CORS and access from other domains (`PRD.md` open question 7).
- API versioning, such as a `/v1` prefix.
- Generating the description from the code or from the Zod schemas.
- New endpoints, including the list sorting and type filter in `ROADMAP.md`.
- Translating the description.
- Deciding any open question in `PRD.md`.

## Open questions

None.
