# Design guide

This guide gives the big picture of the app: what the code covers, and how its parts fit together. The team’s main branch has the data jobs, the search page, the first decision pages, and a small API. The rest has working code on the [events-and-error-messages branch](https://github.com/hwillGIT/boston-circular-economy/tree/events-and-error-messages) of the hwillGIT fork, and the team has not reviewed it yet. Where it differs from something the team has decided or started, the team’s version counts.

The same guide is [a PDF in the team’s shared drive](https://drive.google.com/file/d/1tLpHxywfsrnXfJcs9uusCir15doaWDXF/view?usp=drivesdk).

| Part | Sections |
| --- | --- |
| From the outside in | [1. The surroundings](#1-the-surroundings)<br>[2. The parts that run](#2-the-parts-that-run)<br>[3. Inside the API server](#3-inside-the-api-server)<br>[4. The code](#4-the-code) |
| What the app is about | [5. The business areas](#5-the-business-areas)<br>[6. The repair request](#6-the-repair-request)<br>[7. The stages of a request](#7-the-stages-of-a-request) |
| A request, its events, and its data | [8. One request, step by step](#8-one-request-step-by-step)<br>[9. Events](#9-events)<br>[10. The data](#10-the-data) |
| The map, analytics, errors, and data ingestion | [11. The map](#11-the-map)<br>[12. Analytics](#12-analytics)<br>[13. Customer-aware Error Messaging](#13-customer-aware-error-messaging)<br>[14. How the places get in](#14-how-the-places-get-in) |

## 1. The surroundings

The app is one system for residents, clinics, and the people who run it. All its outside sources are free, and none needs a key.

![Three kinds of people use one app, and nobody needs an account](design-guide/01-surroundings.png)

*C4 level 1, system context · a dashed box is not used by visitors*

## 2. The parts that run

The website talks only to the API, and the API is the only way for a visitor to reach the database. The data jobs and the event worker can stop without taking the site down.

![Five parts, and only the website is online today](design-guide/02-parts.png)

*C4 level 2, containers · five parts that run on their own*

## 3. Inside the API server

The rules sit in the middle and depend on nothing outside. The web layer and the database layer can each be replaced without changing a rule, and an automatic test fails when a file breaks this.

![Every dependency points at the business rules in the middle](design-guide/03-api-server.png)

*C4 level 3, components of the API server · folders in [`server/src`](../server/src)*

## 4. The code

A repair action asks for a storage with certain functions. On the real site it gets PostgreSQL, and in a test it gets a mockUp (csv file). The action is the same in both cases. It can only save inside a transaction, so a change is saved completely or not at all.

![The action knows only the interface, so a test can use a mock database](design-guide/04-code.png)

*C4 level 4, code · how a repair action is connected to PostgreSQL*

## 5. The business areas

Each area has one folder, one set of words, and its own tables. An area refers to something in another area by its number. Repairs is the heart of the app: it is where residents and clinics deal with each other.

![Five business areas, each with its own words and its own data](design-guide/05-business-areas.png)

*Domain-driven design, bounded contexts · each area is a folder in [`server/src`](../server/src)*

## 6. The repair request

A repair request, its contact details, and its history form one unit. Two volunteers who change the same request take turns, so neither can undo the other’s work.

![A repair request and all that belongs to it is saved as one](design-guide/06-repair-request.png)

*Domain-driven design, aggregate · what belongs to a repair request*

## 7. The stages of a request

A request can only move along these arrows. One table in the code holds them all, and the clinic’s page makes its buttons from that table, so it never offers a step that is not allowed.

![Seven stages, and only the clinic can finish a repair](design-guide/07-stages.png)

*State machine · NEXT_STAGES in [`repairs/stages.py`](../server/src/repairs/stages.py), after FR-8 of the functional specification*

## 8. One request, step by step

A resident who loses the connection can press send again. The form carries a random number, so the second copy is recognized and the same tracking code comes back.

![Eleven steps, and six of them succeed or fail together](design-guide/08-one-request.png)

*Sequence · a resident sends a repair request · the blue area is one database transaction*

## 9. Events

Other parts of the app can react to a repair without slowing it down. The event is saved together with the change, so a crash cannot lose one and keep the other.

![An event waits in the database until every listener has it](design-guide/09-events.png)

*Transactional outbox · [`server/src/events`](../server/src/events) and [`scripts/deliver_events.py`](../server/scripts/deliver_events.py)*

A power failure right after an email went out can deliver the same event twice. Each event has a number, so a listener can recognize it.

## 10. The data

The app stores its data in PostgreSQL, in four groups of tables that match the business areas. Names, email addresses, and phone numbers are in one table, so they can be deleted while the request stays for the counts. The team’s first database plan, [issue #90](https://github.com/codeforboston/boston-circular-economy/issues/90), covers the places, what they offer, their sources, anonymous feedback, and the runs of the data jobs. The other tables here go beyond that plan.

![Visitors’ names and contact details are in one table only](design-guide/10-data.png)

*Database schema · [`server/src/persistence/schema.sql`](../server/src/persistence/schema.sql) · an arrow points at the table a record belongs to*

## 11. The map

MapLibre draws the map in the visitor’s browser. The list never depends on it: when the map cannot load, every place is still in the list.

![One set of results fills the list and the map](design-guide/11-map.png)

*Components of the map · [`client/src/components/MapView.tsx`](../client/src/components/MapView.tsx) and [`client/src/lib/map`](../client/src/lib/map)*

On the Explore page, “Search this area” narrows the list to what the map shows. The color of a marker shows whether a place is free, paid, or both.

## 12. Analytics

The app counts in its own tables, with no outside tracking service and no cookies. A visit gets a random number, and the browser forgets it when the tab closes.

![The numbers count visits and ZIP codes, never people](design-guide/12-analytics.png)

*Analytics · from a visit to the impact page · a dashed box is not built*

The server accepts only answers from a fixed list, so no name or other free text can end up in these counts. Impact can also include numbers derived from these counts, such as tons of carbon saved. They would sit in [`impact/rules.py`](../server/src/impact/rules.py), next to the points and credits.

## 13. Customer-aware Error Messaging

A decorator on the server and three safety nets in the browser catch errors. The visitor reads plain words and a next step, and the details go to a log for the maintainers. All the words come from one catalog, which has an entry for each of the 96 things that can go wrong today. The server’s answers have the format of the team’s work in [issue #51](https://github.com/codeforboston/boston-circular-economy/issues/51).

![One error, two messages: plain words for visitors, details for maintainers](design-guide/13-errors.png)

*Error handling · [`server/src/api/refusals.py`](../server/src/api/refusals.py) and [`client/src/lib/errors`](../client/src/lib/errors)*

The product team writes the messages in the catalog. Each one says what happened in everyday words, and then what the visitor can do. Four common problems have the team’s names, such as `INVALID_INPUT`. Every other code starts with the kind of error:

| Code | What went wrong | What the visitor can do |
| --- | --- | --- |
| `VALID` | A form field is missing or wrong | Fix the field |
| `LINK` | A link is incomplete or mistyped | Start over |
| `AUTH` | The clinic key is missing or wrong | Check the key |
| `RES` | The place or request is not there | Start over |
| `DOM` | A repair rule does not allow it | Do what the message says |
| `NONE` | The search worked and found nothing | Change the search |
| `LOAD` | Part of a page did not load | Try again |
| `MAP` | The map did not load | Use the list |
| `SAVE` | A form was not saved | Send it again |
| `RATE` | Too many requests at once | Wait a minute |
| `SYS` | The server failed or is not available | Try again later |
| `NET` | No connection, or no answer in time | Check the connection |
| `UI` | The page crashed, or the site has a newer version | Reload the page |

A new message goes into [`errorCatalog.ts`](../client/src/lib/errors/errorCatalog.ts). A new refusal starts as an error in its business folder, and [`refusals.py`](../server/src/api/refusals.py) gives it a status and a code. When a developer forgets the entry, a GitHub Action adds a draft, and the product team gets a pull request to reword it.

## 14. How the places get in

Two jobs collect the places from public records. A person starts each one by hand. The first saves what it found, so the second can run again without asking the source again.

![Two jobs collect the places, and one store keeps them](design-guide/14-data-ingestion.png)

*Data ingestion · [`etl/`](../etl) and [`packages/data-store`](../packages/data-store) · a dashed line or box is not in use yet*

Both jobs are on the team’s main branch. The finished places will say what each one offers once the team merges [pull request #162](https://github.com/codeforboston/boston-circular-economy/pull/162). Until the PostgreSQL store is ready, [`load_places.py`](../server/scripts/load_places.py) on the fork copies them into the database.
