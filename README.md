# Boston Circular Economy

A volunteer [Code for Boston](https://codeforboston.org/) project, in partnership with the Circular Economy team in the City of Boston Environment Department.

This project connects Greater Boston residents with local places to repair, reuse, or donate items, keeping more of them out of the trash.

**Live site:** https://codeforboston.github.io/boston-circular-economy/

## Join us

Everyone is welcome. Alongside developers, we need designers, researchers, and product thinkers. We meet at Code for Boston hack nights, online every Tuesday from 7 to 9:00 p.m. ET and in person on the first and third Tuesday of each month. See [codeforboston.org](https://codeforboston.org/) for how to join and RSVP, and say hi in `#circular-economy` on the [Code for Boston Slack](https://inviter.co/cfb-slack).

Once you're in, start with our [onboarding document](https://docs.google.com/document/d/1ja4MXAvy5s0U7pD5Xx5rr62x4_BU_biYdjbRFC0GQyU/edit?tab=t.0#heading=h.80ojjizca2at).

## How it fits together

```mermaid
flowchart LR
    S["Data sources"] --> E["etl/"] --> D[(Location data)] --> A["server/"] --> C["client/"]
```

| Part | What it is | Setup and details |
| --- | --- | --- |
| [`client/`](client/) | React + Typescript website | [Client README](client/README.md) |
| [`server/`](server/) | FastAPI backend that serves location data | [Server README](server/README.md) |
| [`etl/`](etl/) | Pipeline that fetches, normalizes, and merges locations from sources like Google Places and OpenStreetMap | [ETL README](etl/README.md) |
| [`packages/`](packages/) | Shared Python code used by `etl/` and `server/` | [contracts](packages/contracts/README.md), [data-store](packages/data-store/README.md) |

Designs live in our [Figma file](https://www.figma.com/design/KM7zoiBsiEhLITkrWGkpUh/Circular-Economy---Product-Design).

## Running locally

You'll need [Node.js](https://nodejs.org/) for the client and [uv](https://docs.astral.sh/uv/getting-started/installation/) for the Python parts.

To run the website with real data, follow **[Client: Running locally](client/README.md#running-locally)**. It walks through starting the API alongside the site. To work on the API or the data pipeline on their own, see the [Server README](server/README.md) or the [ETL README](etl/README.md).

## What does the app do today?

The client is a repair and reuse decision tool for Boston residents. It has these pages.

| Area | Routes | What it does |
| --- | --- | --- |
| Decision journey | `/decide`, `/decision/goal` to `/decision/travel` | Asks for a goal, the items, priorities, and travel limits. Then it opens `/search` or `/results`. |
| Results | `/search`, `/results`, `/options/$optionId` | Lists providers as cards, with an optional map. A card opens the provider page. |
| Explore | `/explore` | Shows all providers as a list and a map. |
| Follow-up | `/confirmation`, `/repair-form`, `/feedback`, `/faq` | Takes a registration for a provider, then shows a confirmation and a repair note form. Takes feedback on a listing or on the tool. Answers common questions. |

The server on this branch serves `GET /api/v1/search`, `GET /api/v1/ping`, and `POST /api/v1/feedback`. The feedback route answers 501 to a valid body.
The client pages above call other routes, such as `/api/v1/locations`. The server does not define those routes yet.
[Architecture](docs/architecture.md) and [Data and API](docs/data-and-api.md) give the details.

## How do I run and test it?

Run each command from the repository root unless the line says otherwise.

| Task | Command |
| --- | --- |
| Install the client | `npm install` |
| Run the client | `npm run dev` |
| Test the client | `npm test` |
| Build the client | `npm run build -w client` |
| Lint the client | `npm run lint -w client` |
| Install the Python projects | `uv sync --all-packages --locked` |
| Run the API | `cd server && uv run uvicorn main:app --app-dir src --reload` |
| Test the Python projects | `uv run pytest` |
| Fetch source data | `uv run scrape-to-local` |
| Merge source data | `uv run merge-process-to-local` |

Two commands fail on this branch. `npm run build -w client` stops on two type errors in `pages/search.tsx`, because the committed `client/src/routeTree.gen.ts` is stale. `npm test` and `npm run dev` regenerate that file, and the build then succeeds. `npm run lint -w client` reports errors in existing files.

Tests marked `network` are skipped by default. `uv run pytest -m network` runs them against live services.
The client dev server forwards `/api` requests to `http://127.0.0.1:8000`.
The API and both pipeline jobs read and write the directory in `ETL_DATA_DIR`. The default is `data`.

## Where are the guides?

| Guide | Question it answers |
| --- | --- |
| [Architecture](docs/architecture.md) | How do the client and server divide the work, and where does journey state live? |
| [Data and API](docs/data-and-api.md) | Which calls exist, what do they send, and what happens when one fails? |
| [Domain and schema](docs/domain-and-schema.md) | What does each project term mean, and which values are allowed? |
| [Data pipeline](docs/data-pipeline.md) | How does source data become the location file, and what remains after a failure? |
| [Contributing](CONTRIBUTING.md) | How do we propose, document, and review a change? |

Source files hold their own contracts as TSDoc and docstrings. A guide links to a contract and does not repeat it.

## Milestones

We're working toward **Proof of Concept**: a full vertical slice that is live and usable. See all [milestones](https://github.com/codeforboston/boston-circular-economy/milestones) for what comes after.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for team norms and how we propose, pick up, and review work. Tickets live on the [project board](https://github.com/orgs/codeforboston/projects/21).

All contributors are expected to follow the Code for Boston [Code of Conduct](https://codeforboston.org/code-of-conduct/).

## Points of contact

| Role | Name | Contact |
| --- | --- | --- |
| Project lead | Matt Clarke | Slack: `@Matt Clarke`, Github: [@MattClarke131](https://github.com/MattClarke131) |
| Project Sponsor | Allon Dubler | Slack: `@Allon Dubler`
| Lead Designer | Kitty Chan | Slack: `@Kitty Chan`, Github: [@kittychandesign](https://github.com/kittychandesign) |

## License

[MIT](LICENSE)
