# mediateka-api: product requirements

## Product

A REST API where a person keeps a personal list of the books, movies, series and games they plan to consume, are consuming, or have finished, with a rating for finished ones. There is no frontend: clients call the API with `curl` or any HTTP client.

## Users

Each user is one person with one account and one personal list. Users never see each other's items.

## Features

- **Account**: register with email and password, log in, log out, see the current user. Login gives a session cookie.
- **Media items**: create, read, update and delete own items. Each item has a title, a type, a status, an optional rating and a completion date.
- **List**: own items, newest first, in pages, with optional filters by status and by type.

## Business rules

Accounts and sessions:

1. An email belongs to one account only. Email is case-insensitive.
2. A password has at least 8 characters.
3. A session lasts 7 days from login. A user may have several sessions at once. Logout ends only the current session.

Items:

4. A user reads and changes only their own items. Another user's item behaves as if it does not exist.
5. A type is one of `book`, `movie`, `series`, `game`.
6. A status is one of `planned`, `in_progress`, `completed`. A new item is `planned` unless the client says otherwise.
7. A title has 1 to 100 characters after trimming spaces. Titles do not have to be unique: one user may have several items with the same title and the same type.
8. A rating is an integer from 1 to 5.
9. Only a `completed` item has a rating. A rating on any other status is rejected.
10. A `completed` item may have no rating.
11. The rating and the status can change later.
12. When an item becomes `completed`, the server sets the completion date to the current time. The client does not send it.
13. When an item stops being `completed`, its rating and completion date are cleared. See open question 1.

List:

14. The list is sorted newest first by default. With `sort=rating` it is sorted by rating, highest first; items without a rating come last; items with the same rating, and items without one, are newest first. A page holds 20 items by default and 100 at most.

## Open questions

1. When an item leaves `completed`, should the rating and completion date be cleared (current behavior), or kept, for example for a re-read or re-watch?
2. Should the client be able to set the completion date, for example for something finished in the past?
3. Which filters, sorting and search does the list need beyond the status and type filters and the rating sort: title, a rating filter, completion date?
4. Should a business-rule violation, such as a rating on an item that is not completed, return 400 (current behavior) or another code such as 409 or 422?
5. Which account features are needed: change password, delete account, log out of all devices, a limit on login attempts?
6. Is 7 days the right session length? Should activity extend a session?
7. Who will call the API: only `curl`, or later a frontend that needs CORS?
8. Should a `completed` item be able to drop its rating while it stays `completed`? Today the only way is to change the status.
