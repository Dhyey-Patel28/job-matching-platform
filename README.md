<div align="center">

<img src=".github/images/logo.svg" width="72" alt="">

# Pairoq

**Only talk when you both want to.**

A job matching app where a chat opens only after the candidate and the employer both say yes.

[![Open the live app](https://img.shields.io/badge/live-pairoq.vercel.app-ffc42e?style=flat-square&logo=vercel&logoColor=white)](https://pairoq.vercel.app)
[![Tests](https://img.shields.io/github/actions/workflow/status/Dhyey-Patel28/pairoq/ci.yml?branch=main&style=flat-square&label=tests)](https://github.com/Dhyey-Patel28/pairoq/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/github/license/Dhyey-Patel28/pairoq?style=flat-square&color=14213d)](LICENSE)

![Next.js 15](https://img.shields.io/badge/Next.js%2015-14213d?style=flat-square&logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React%2019-14213d?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-14213d?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%204-14213d?style=flat-square&logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-14213d?style=flat-square&logo=threedotjs&logoColor=white)
![Prisma 6](https://img.shields.io/badge/Prisma%206-14213d?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14213d?style=flat-square&logo=postgresql&logoColor=white)

### [Try it now, no account needed](https://pairoq.vercel.app)

[What it does](#what-you-can-do) &nbsp;|&nbsp; [What it shows](#what-this-project-shows) &nbsp;|&nbsp; [How it works](#how-a-match-happens) &nbsp;|&nbsp; [Run it](#run-it-on-your-computer)

[![A visitor likes a job, switches to the employer's side, likes the candidate back, sees "You both said yes" and sends the first message](.github/images/demo.webp)](https://pairoq.vercel.app)

</div>

## Why it exists

Most job hunting is one side talking and the other side not answering. Candidates send applications into silence, and employers write to people who were never interested. Pairoq flips the order: you find out that you both want to talk, and then you talk.

## See it in a minute, no account needed

1. Open the site and choose **Try it** in the top bar. You are now Alex Morgan, looking for work.
2. Like or pass on the first card. The next one is the **Store Supervisor** job: like it.
3. Choose **Switch to hiring**. Now you run the shop that posted it, and Alex is the first card.
4. Like Alex back, and watch the lights come on.

Your visit is private and is gone after a day. Jobs and people marked **Example** are made up.

![On a phone: a job card with pay, hours and reasons it could suit you, the match screen, and the chat that follows](.github/images/phone.webp)

## What you can do

- **Decide with the facts in front of you.** Pay, hours, start date and experience are on the card.
- **See why it could suit you.** "You have Inventory and Customer care. Can pay what you asked for." These come only from what both sides wrote. Nothing is scored or guessed.
- **Chat and set up an interview**, once you have matched.
- **Look for work, hire, or do both** from one account.
- **Stay in control.** Block or report someone, sign out your other devices by changing your password, or delete your account.

## What this project shows

| | What was built | Where to look |
| --- | --- | --- |
| **Product** | One clear rule, both sides of a market in one app, and a demo that lets you play both | [Visits](apps/web/src/server/visit.ts) |
| **Design** | One visual idea, lit windows at dusk, carried from the landing page to the match screen, on desktop and phone | [Cards](apps/web/src/components/Card.tsx), [match screen](apps/web/src/components/MatchMoment.tsx) |
| **Front end** | A deck that works by drag, button or arrow key, and brings the card back if saving fails | [Card deck](apps/web/src/components/SwipeDeck.tsx) |
| **Back end** | Matching that stays correct when two people act at the same instant | [Matching](apps/web/src/app/api/swipes/route.ts) |
| **Security** | Sessions that can be ended everywhere, attempt limits, and checks on every request | [Sessions](apps/web/src/server/auth.ts), [limits](apps/web/src/server/limits.ts) |
| **Testing** | Privacy and race conditions tested against a real database on every push | [Tests](apps/web/tests/account-safety.test.mjs) |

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

## How the pieces fit

```mermaid
flowchart TB
  P[Browser: React screens] --> W[Middleware: a fresh script policy for each page]
  P --> R[API routes: check the request, the session and the limits]
  R --> D[(PostgreSQL, through Prisma)]
  R --> E[Email: confirm an address, reset a password]
```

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

Pairoq started as a class team project and was later redesigned and rebuilt by [Dhyey Patel](https://github.com/Dhyey-Patel28). Found a bug or have an idea? [Open an issue](https://github.com/Dhyey-Patel28/pairoq/issues/new/choose), or read [how to contribute](CONTRIBUTING.md). Released under the [MIT License](LICENSE).
