# Filter the media list by type

ROADMAP task: "Filter the media list by type". Behavior comes from `PRD.md` and from decisions the user confirmed on 2026-12-27. It settles the type part of `PRD.md` open question 3.

## Goal

A user can see only their books, only their movies, only their series or only their games.

## Done when

Choosing the type:

- `GET /media` with no `type` parameter returns items of all types, as today.
- `GET /media?type=book` returns only items of type `book`. The same holds for `movie`, `series` and `game`.
- One request selects one type.
- Any other value of `type` returns 400 in the same shape as other invalid query parameters, with the error under `type`. This includes:
  - an unknown value, such as `type=music`;
  - a value in another case, such as `type=Book`: values are case-sensitive;
  - an empty value, `type=`;
  - a repeated parameter, such as `type=book&type=movie`, even when both values are valid.

With other parameters:

- `type` works together with `status`, `sort`, `page` and `perPage`. The list is filtered by `type` and `status`, then sorted, then split into pages.
- `totalItems` and `totalPages` count only the items that match the filters.

Documentation:

- `docs/openapi.yaml` describes `type` on `GET /media`: its values and the 400 for an invalid value.

## Edge cases

- A user with no items of the selected type: an empty `items` list, `totalItems` 0, `totalPages` 0.
- `GET /media?type=game&status=completed&sort=rating`: completed games by rating, then completed games without a rating.
- An item changes its type (`PATCH /media/:id`): it is in the list of its new type on the next request.
- Another user's items never appear, whatever the type.

## Out of scope

- Several types in one request.
- Search by title.
- A filter by rating.
- Any change to the other endpoints.

## Open questions

None.
