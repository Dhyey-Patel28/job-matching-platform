# Pairoq

**Only talk when you both want to.**

Most job hunting is one side talking and the other side not answering. Candidates send applications into silence, and employers write to people who were never interested. Pairoq flips the order: you find out that you both want to talk, and then you talk.

Candidates see jobs one card at a time. Employers see people the same way. Like or pass. When both sides say yes, a chat opens. If only one does, nobody gets an awkward message.

### [Try it at pairoq.vercel.app](https://pairoq.vercel.app)

[![The Pairoq landing page: an evening sky with birds and a kite, and the words Only talk when you both want to](.github/images/landing.webp)](https://pairoq.vercel.app)

## See it in a minute, no account needed

1. Open the site and choose **Try it** in the top bar. You are now Alex Morgan, looking for work.
2. Like or pass on the first card. The next one is the **Store Supervisor** job: like it.
3. Choose **Switch to hiring**. Now you run the shop that posted it, and Alex is the first card.
4. Like Alex back, and watch the lights come on.

Your visit is private and is gone after a day. Jobs and people marked **Example** are made up.

| One card at a time | Both said yes |
| --- | --- |
| ![A job card with pay, hours and three reasons it could suit you](.github/images/card.webp) | ![The match screen: a lit shop and a lit window joined by a string of bulbs](.github/images/match.webp) |

## What you can do

- **Decide with the facts in front of you.** Pay, hours, start date and experience are on the card.
- **See why it could suit you.** "You have Inventory and Customer care. Can pay what you asked for." These come only from what both sides wrote. Nothing is scored or guessed.
- **Chat and set up an interview**, once you have matched.
- **Look for work, hire, or do both** from one account.
- **Stay in control.** Block or report someone, sign out your other devices by changing your password, or delete your account.

## How a match happens

```mermaid
flowchart TB
  A[Candidate likes a job] --> S[(Saved quietly)]
  B[Employer likes a candidate] --> S
  S --> Q{Did both say yes?}
  Q -- Not yet --> W[Nobody is told]
  Q -- Yes --> M[Match, and a chat opens]
```

It looks simple until both people press Like in the same instant. Each request could check for the other's like, find nothing, and leave two people who agreed but never matched. So both requests lock the same candidate row before they save. Whichever comes second has to see the first. A unique key on the match means it can't be created twice either.

## Under the hood

Some of the problems that were more interesting than they first looked:

- **A demo that can't leak.** Each visit gets its own pair of accounts, one per side, and the queries that find people check which world you are in. Visitors never see real accounts, real accounts never see visitors, and no visitor sees another.
- **Blocking without telling.** A blocked chat gives the same answer as one that never existed, and the app never tells anyone they were blocked.
- **Deleting without breaking.** Your profile and words go, and the other person keeps a read-only chat with "Deleted account".
- **Signing out everywhere.** Sessions carry a version number. Changing your password raises it, and every older session stops working.
- **Limits that hold.** Sign-in attempts are counted in PostgreSQL in one atomic step, so the limit is the same whichever server answers.
- **A strict browser policy.** The browser only runs scripts that come from the app itself, and inline ones need a code made fresh for each page load.

The [tests](apps/web/tests/account-safety.test.mjs) cover accounts, privacy and matching, including the races: a like against a block, a message against a deletion, two password changes at once. GitHub runs them on every push against a real, temporary PostgreSQL database.

## Built with

- **App:** Next.js, React, TypeScript, Tailwind CSS
- **Landing page:** Three.js, loaded after the page is already readable, and kept still for people who prefer less motion
- **Data:** PostgreSQL, Prisma, and Zod to check every request
- **Hosting:** Vercel, with GitHub Actions for tests

Where to look first: [matching](apps/web/src/app/api/swipes/route.ts), [visits](apps/web/src/server/visit.ts), [sign-in and sessions](apps/web/src/server/auth.ts), [the card deck](apps/web/src/components/SwipeDeck.tsx).

## Run it on your computer

You need Node.js 22 and a PostgreSQL database. Create `apps/web/.env`:

```bash
DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/pairoq
JWT_SECRET=any-long-random-text
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Then, from the main folder:

```bash
npm install
cd apps/web
npx prisma migrate deploy
node --env-file=.env prisma/seed-examples.mjs
npm run dev
```

Open http://localhost:3000 and choose **Try it**. To run the tests, follow the steps in [`scripts/ci-tests.sh`](scripts/ci-tests.sh).

## Who made it

Pairoq started as a class team project and was later redesigned and rebuilt by [Dhyey Patel](https://github.com/Dhyey-Patel28). Changes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT License](LICENSE).
