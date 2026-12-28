# Sort the media list by rating

ROADMAP task: "Sort the media list by rating". Behavior comes from `PRD.md` and from decisions the user confirmed on 2026-12-27. It settles the sorting part of `PRD.md` open question 3.

## Goal

A user can see their best-rated items first, without losing the current newest-first list that existing clients rely on.

## Done when

Choosing the order:

- `GET /media` with no `sort` parameter returns items newest first, as today (`PRD.md` rule 14).
- `GET /media?sort=newest` returns the same order as no `sort`.
- `GET /media?sort=rating` returns items by rating, highest first: 5, then 4, down to 1.
- Any other value of `sort` returns 400 in the same shape as other invalid query parameters, with the error under `sort`. This includes:
  - a value in another case, such as `sort=Rating`: values are case-sensitive;
  - an empty value, `sort=`;
  - a repeated parameter, such as `sort=rating&sort=newest`, even when both values are valid.

Rating order:

- Items without a rating come after all rated items, at the end of the list. They stay in the list.
- Items with the same rating, and the items without a rating, are ordered newest first.
- The order is stable: the same request on the same data returns the same order, so no item appears on two pages or on none.

With other parameters:

- `sort` works together with `status`, `page` and `perPage`. The list is filtered by `status`, then sorted, then split into pages.
- `totalItems` and `totalPages` are the same for every `sort` value.

Documentation:

- `docs/openapi.yaml` describes `sort` on `GET /media`: its values, its default, the place of items without a rating, and the 400 for an unknown value.

## Edge cases

- An item has no rating when its status is `planned` or `in_progress` (`PRD.md` rule 9), and may have none when it is `completed` (rule 10). All of these go to the end.
- `GET /media?status=completed&sort=rating`: completed items from 5 down to 1, then completed items without a rating.
- `GET /media?status=planned&sort=rating`: no item has a rating, so the whole list is newest first.
- A rating changes (rule 11), or an item leaves `completed` and loses its rating (rule 13): the item moves to its new place on the next request.
- A user with no items, or a page past the last one: an empty `items` list, as today.

## Out of scope

- Sorting by any other field: title, type, `completedAt`, `updatedAt`.
- Rating order from lowest to highest.
- Sorting by several fields that the client chooses.
- The filter by type: the next task in `ROADMAP.md`.
- A filter by rating, such as "4 and higher".
- Search by title.
- Any change to the other endpoints.

## Open questions

None.
