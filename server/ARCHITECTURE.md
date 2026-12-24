# How the server is organized

These rules are for anyone who adds to the server, people and coding agents alike. Each one says why it
exists. `tests/test_architecture.py` checks the rules marked **checked**, so a pull request that breaks
one fails.

## The path of a request

```
browser → api/ → actions.py → rules
                     ↓
                 storage.py  ← persistence/ → PostgreSQL
                                                  ↓
                          scripts/deliver_events.py → listeners.py
```

| Folder | Holds | May import |
| --- | --- | --- |
| `api/` | Routes: the address, the input, and the answer | business folders, FastAPI |
| `places/`, `repairs/`, `personas/`, `impact/` | What the site does and the rules it follows | each other, `fields`, `contracts`, Pydantic |
| `events/` | What happened, and who hears about it. It follows the rules of a business folder | the same |
| `persistence/` | All SQL, and reading the ETL files | business folders, the PostgreSQL driver |

A business folder uses the same file names as the others:

| File | Holds |
| --- | --- |
| `models.py` | The data that goes in and comes out |
| `rules.py`, or a clearer name such as `stages.py` | Decisions, as plain functions with no database |
| `actions.py` | One function for each thing a person can do |
| `storage.py` | Says what the actions need to find and save. `persistence/` does the work |

## The rules

1. **Business folders never import FastAPI, the database, or `config`.** (checked) The site can then
   change its database or its web framework without touching a rule, and a rule can be tested alone.
2. **A route calls one action and nothing else.** (checked) A decision made in a route cannot be reused
   by a script or found by the next developer.
3. **`api/dependencies.py` alone decides where data comes from.** (checked) It already chooses between
   two sources of places, PostgreSQL and the ETL files, and the search route cannot tell which it got.
4. **SQL lives in `persistence/`.** (checked)
5. **Saving only works inside `with storage.transaction() as unit:`.** (checked) `storage` can look things
   up, and only `unit` can save. Everything the unit saves is saved together, or not at all. Whoever
   forgets the transaction gets an error the first time the line runs.
6. **Stages and the changes between them live in one table.** For repair requests it is `NEXT_STAGES` in
   `repairs/stages.py`. Nothing else may decide what comes next.
7. **What happened is added, never edited.** `repair_request_changes` and `persona_choices` only grow, so
   the history of a request and every change of mind stay readable.
8. **A form that is sent twice is saved once.** The browser sends a random number with each submission,
   and the database accepts each number once.
9. **Names, emails, and phone numbers live only in `repair_request_contacts`.** They are deleted when the
   repair ends or after 180 days. No other table may hold them or point to them, and `events` may not
   either. Personas and visits have random ids that are never linked to a request.
10. **An address on the site holds what the visitor is looking at, never who they are.** Search filters
    belong in the address, so a refresh or a shared link shows the same page. Contact details do not.
11. **A refusal is an exception with a plain name and a code.** `api/refusals.py` gives it the code of its
    entry in the website's
    [`errorCatalog.ts`](../client/src/lib/errors/errorCatalog.ts). Visitors read the words in that entry,
    which the product team writes. Its own message is for people who use the API without the website.
    A rule without a code gets one from `scripts/complete_refusals.py`, before the tests run.
    Every error answer has the same five parts, from the team's work in issue #51: `code`, `message`,
    `request_id`, `retryable`, and `details`. `api/answers.py` fills them in.
12. **Every file, class, function, and constant explains itself in everyday words.** (checked by
    `tests/test_comments.py` in the root) [CONTRIBUTING.md](../CONTRIBUTING.md#how-do-i-comment-code) says
    how. Docstrings of routes and of the models they use also appear in the API documentation at `/docs`,
    so write those for people outside the team.
13. **An event is saved in the same transaction as the change it tells about.** Use one `unit` for both.
    The server can stop at any moment. Then both are there, or neither is, and nobody acts on something
    that never happened.
14. **A listener may get the same event twice.** This happens when the power fails right after an email
    went out. Use `event.id` to notice it where that matters.
15. **Something nobody expected is told twice.** `api/failures.py` stands around the whole server, so a
    route needs no code for it. The visitor reads a calm sentence, and the log gets the whole cause. Both
    carry the number of the request, which the website keeps off the screen. Never put the cause in the
    answer. The log can repeat what the database said, so only people who look after the site may read it.

## Names

| Thing | Form | Examples |
| --- | --- | --- |
| Action | What the person wants, as a command | `submit_repair_request`, `cancel_repair_request`, `load_places` |
| Reading action | `get_`, `list_`, or `find_` | `get_repair_status`, `list_clinics` |
| Something that happened | Past tense | `submitted`, `resolved_fixed`, `repair_requested` |
| Refusal | What is wrong | `UnknownClinic`, `StageChangeRefused` |
| Input from the browser | Ends in `Input` | `RepairRequestInput` |
| Saved records, for looking | Ends in `Reader` | `RepairRequestReader` |
| Saved records, for saving | Ends in `Repository`. Only a transaction gives you one | `RepairRequestRepository` |

Avoid names that fit anything: `process`, `handle`, `update`, `manager`, `data`. The route, its function,
and the action share one name wherever they can.

## Add an action

Example: a resident adds a note to a repair request.

1. **Rule.** In `repairs/stages.py`, write when a note is allowed, and test it without a database.
2. **Input.** In `repairs/models.py`, add `RepairNoteInput`.
3. **Storage.** In `repairs/storage.py`, add `add_note` to `RepairRequestStore`. Something that only looks
   goes into `RepairRequestList`.
4. **Action.** In `repairs/actions.py`, write `add_repair_note(storage, tracking_code, note)`: open a
   transaction, lock the request, check the rule, save. Test it with a stand-in, as
   `tests/test_repair_actions.py` does.
5. **SQL.** Add the column or table to `persistence/schema.sql`, and the query to
   `RepairRequestRepository` in `persistence/repair_requests.py`. Something that only looks goes into
   `RepairRequestReader`.
6. **Route.** In `api/public/repair_requests.py`, add a function that calls the action. Put
   `@explains_refusals()` under the route.
7. **Types.** Run `npm run gen:api` in `client/`.

A new area of the site, such as clinic dates, gets a new folder in `src/` with the same files. The checks
cover it from the first commit.

## React to something that happened

Example: email the clinic when a request arrives.

1. **Listener.** In `events/listeners.py`, write a class with a `name`, the `kinds` it wants, and `receive`.
   Raise any error to get the event again later. Add the class to `LISTENERS`.
2. **Event.** If the kind does not exist yet, add it to `EventKind`. Then call `unit.events.add(...)` in
   the action, next to the change it tells about.

`scripts/deliver_events.py` does the rest. It tries again after 1, 2, 4, 8, and 16 minutes, and then waits
for a person. The action never waits for a listener, so a slow email service cannot keep a visitor waiting.

## Left out on purpose

The site is small, and the City will have no engineers to look after it. Add one of these when its reason
arrives, not before.

| Idea | Add it when |
| --- | --- |
| Collecting errors from visitors' browsers | The team has a place to read them. Pass it to `GlobalErrorInterceptor` in `client/src/main.tsx`. Today they stay in the console of that browser |
| Emails or texts to visitors | The City has chosen a service for it. Add a listener. A finished repair deletes the contact details at once, so "your item is ready" needs them kept until that message is out |
| Interchangeable ways to deliver a request | Requests reach places in a second way, such as email |
| Separate tables for reading | A page is slow, and an index does not fix it |
| A dispatcher between routes and actions | Never, as long as a route can call a function |
| Points and badges for a person | The team decides to have accounts. Points belong to ZIP codes today |
| A code generator for new folders | People copy the files wrongly even with this page |
