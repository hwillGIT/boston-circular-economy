# Contributing Guide

## Circular Economy Team Norms

As a volunteer-driven team at Code for Boston, we are designing and developing a circular-economy website that helps Boston residents repair and reuse more items rather than throw them out. To learn more about Code for Boston and how to join it, check out their [website](https://codeforboston.org/).

### Onboarding

We need to minimize friction to first contribution. To that end, we want to have a new member speak in a meeting with us as soon as possible.

When a newcomer enters the room, we will progress as follows:

- Pause the current topic of discussion, making note of where we are
- Ask two questions:
   - How might you like to contribute to a volunteer project like this one?
   - What is an item that you'd like to see reused, repaired, or repurposed instead of being thrown out?
 - Direct the newcomer to onboarding resources and whichever room is most relevant to their expressed interests
 - Continue the meeting where we left off

Onboarding resources are in the [onboarding folder](https://drive.google.com/drive/folders/1VwGplVI0PalVvoBEQXzUnyOGlLbnntGg), with the [onboarding document](https://docs.google.com/document/d/1ja4MXAvy5s0U7pD5Xx5rr62x4_BU_biYdjbRFC0GQyU/edit?tab=t.0#heading=h.80ojjizca2at) as the main entry point.

### Contributing

There is a lot of room for flexibility in contributing! We want volunteers to feel comfortable taking initiative and getting involved on day one. The following sections offer some structure and guidelines for contributing, but are not exhaustive.

#### Creating structured work

This is the primary work mode for tech leads. It is usually the case that we have more engineering resources than we have ticketed work. Creating tickets allows us to tap into those resources. Tickets should have a clear scope, and all necessary context either present in the ticket itself, or links to documents with context.

General guidance for creating structured work:

- Keep the work scope small and atomic. Reviewing code is much easier in smaller PRs.
- Be conscious of dependencies. Parallelizable work is ideal.

#### Proposing work

We welcome new ideas and effort that isn't already predefined. The best way to venture off in a new direction is to first talk about it with the team. We share relevant past context, and make sure the work would not negatively impact existing or upcoming work. Then the person proposing the work can go off and build, presenting a prototype, or exploration, or completed feature, depending on what seems most appropriate.

You can propose work either by posting in [Slack](https://inviter.co/cfb-slack) or by talking about it during a hack night. If you want to talk about it during a hack night, place an item in the [agenda](https://docs.google.com/document/d/1qUKacbc9PmjSk93_FBUlVJBr6ZguFLpsNJ173IN11Ag/edit?tab=t.0#heading=h.ngglse4110bn).

#### Working on predefined work

Predefined work will exist as tickets with a defined scope of work. You can assign tickets to yourself through our [project management tool](https://github.com/orgs/codeforboston/projects/21). You can also ask for clarifying information, make suggestions, or propose alternatives as you see fit. You can do this either in Slack, the ticket itself, or during a hack night.

You may, in the process of working on predefined work, discover it is more complex than originally understood. You are encouraged to break up the work into smaller parts. We prefer a stream of frequent, small PRs to waiting months for a giant PR.

You may also find issues in the codebase adjacent to the work area. You can include small changes in those areas, but for anything significant, you are encouraged to open a separate PR.

If you find that you are unable to continue a ticket, please post in Slack, and take your head off of the ticket. If we haven't heard from you in 2 weeks, we will assume you left the project and we will reassign the work.

#### Reviewing code

The only way to get code merged is to get code reviewed. This is a fairly safe and non-committal way to contribute to this project. By reviewing code, not only do you increase confidence in our codebase, but you also develop a better understanding of the codebase yourself!

Aim to review at least two PRs for every one that you submit. We want redundant reviews. Partial reviews are also completely fine; just explain which parts you reviewed, and which you did not.

See this [document](https://docs.google.com/document/d/104KahwT6rH01jPD-wx9aKHZOkd-ZYY_11-3SG5z9Z80/edit?tab=t.0) for specific guidelines for reviewing code.

#### Using AI

AI use is encouraged! Whether it is writing code, or writing documents, AI can accelerate our progress. There are two caveats with using AI:
1. You should understand, and review everything you submit. AI hallucinates, and hallucinations aggregate.
2. Keep in mind that the real bottleneck is reading and reviewing AI generated content. Be conscious of the scope of what you generate. Someone has to read all of it, so keep them in mind.

#### Communication

Some guidelines on communicating on Slack:

- Provide context in your communications with links to docs, tickets, code, resources, etc.
- Err on the side of over-communicating. Avoid flooding the chat with what you share. Keep posts less than a page height. If you have more than that to post, instead post a summary and link to more resources in the [Google Drive](https://drive.google.com/drive/folders/0AOq9AjRQulY0Uk9PVA).
- Use Slack threads to continue conversations. This keeps conversations organized and focused.
- Slack should not be used directly as documentation.

Some guidelines in communicating during hack nights:

- Pay attention to who is talking, and how much. If you notice someone who hasn't spoken much wants to say something, give them the floor.
- Give newcomers, or more junior contributors, earlier opportunities to speak.
- It is okay to have periods of silence. This gives more people opportunities to speak.

#### Leadership communication

If you are leading some part of the project, regularly communicate updates and decisions made. How you do that is up to you, as long as it is consistent and visible. We suggest posting in Slack channels or keeping a log document. 

Please also communicate conversations you had with other organizations relevant to our project.

#### Documentation

Document software decisions in implementation details, code-discussion summaries, GitHub PRs, or tickets. Document product resources and research in the [Google Drive](https://drive.google.com/drive/folders/0AOq9AjRQulY0Uk9PVA).

Contracts live in the code, in the comment above the function or component, and are reviewed there. A separate per-file doc holds only a fact that spans files.

#### How do I comment code?

Every TypeScript and Python file explains itself, so that a new volunteer understands it without asking anyone. Write for someone who has never seen the project.

1. **Start the file with an overview.** Say what the file is for. A comparison with something from everyday life helps when the idea is hard to picture. Explain the comparison too.
2. **Put a comment above every part:** each type, option, constant, class, field, function, and effect. Say what it does, and why it is there when the code cannot show that.
3. **Use everyday words.** "Closes the panel with Escape" beats "handles the keydown event". Keep the technical word only when a reader has to search for it.
4. **Explain, do not repeat.** `/** The name. */` above `name` is fine when there is nothing more to say. Add an example, a limit, or a reason wherever there is one.
5. **Leave out tags** such as `@param` and `@returns`. The types already say that part.
6. **Change the comment together with the code.** A wrong comment is worse than none.

```ts
/**
 * @fileoverview visit.ts
 *
 * Think of this file as the clicker someone holds at a museum door. It counts that a visit happened
 * and what the visitor looked for, and has no idea who walked in.
 */

/** What a Massachusetts ZIP code looks like. Our counts are about neighborhoods here. */
const MASSACHUSETTS_ZIP = /^0(1\d|2[0-7])\d{2}$/;

/**
 * Keeps the visit in the browser and sends it to the server.
 *
 * Counting must never get in anyone's way. When it fails, the visitor hears nothing about it.
 */
function save(visit: PersonaVisitInput): void {
```

In Python the same comments are docstrings: one at the top of the file, and one in each class and function. A comment above a constant starts with `#`.

`npm run lint -w client` reports every TypeScript part without a comment (the rule is [`explain-code`](client/eslint-rules/explain-code.js)). `uv run pytest` does the same for Python (see [`tests/test_comments.py`](tests/test_comments.py)). Both can see that a comment is missing. Only a reviewer can see that it is unclear, so read the comments of a pull request as closely as its code.

#### Where do error messages go?

Every message about something that went wrong has an entry in [`errorCatalog.ts`](client/src/lib/errors/errorCatalog.ts). Developers add the entry and say when it happens. The product team writes the words. A page uses the entry, as in `ERROR_CATALOG.IMPACT_NOT_LOADED.message`, and the server sends its code.

If you forget, nothing stops. The checks add the entry with your sentence as a draft, and after the merge [a workflow](.github/workflows/error_catalog.yml) opens a pull request where the product team can reword it. To do it yourself, run `npm run errors:complete -w client` and `uv run python server/scripts/complete_refusals.py`.

#### How do guides and contracts relate?

The guides in [`docs/`](docs/) hold facts that no one source file owns. The README links to each guide.
A guide links to the source contract, which holds each parameter and algorithm once. A reader who needs the detail follows the link.
Define each project term one time, in [`docs/domain-and-schema.md`](docs/domain-and-schema.md).

A behavior change updates the contract, the guide, and the tests in the same pull request.

#### How do I review a documentation change?

Do these steps in order. Read the output of each check. An exit code alone is not enough.

1. Compare each signature in the doc with the code.
2. Run `npm test`. Record each substitute that a test uses, such as a stub or a fake.
3. Run each example with fictional data in a temporary directory. Keep that scratch work out of the repository.
4. Compare the code before and after the change with comments removed. The two must be identical.
5. Run `npx tsc -b` and `npm run lint -w client` in `client/`. Compare the lint output with the output before your change. Run `npm test` first, because it regenerates a stale `routeTree.gen.ts`, which `tsc -b` reads.
6. Run `git diff --check`.
7. Check each link and each source reference.
8. Read the result for meaning.

`npm test` rewrites `client/src/routeTree.gen.ts` when it differs from the route files. Discard that change unless your change adds or removes a route.

## Prototyping

### Client-Side Prototyping

Use `/dev/` for prototyping and experimentation in the client app. Pages under `client/src/pages/dev/` are accessible at `/dev/` in development and listed on the dev index. Prototypes don't need to meet production standards; use them to explore ideas before building the real thing. When a prototype is ready to graduate, move it out of `client/src/pages/dev/` into the appropriate location.
