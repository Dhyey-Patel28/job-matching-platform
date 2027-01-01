# Pairoq

A job matching app. Candidates and employers see each other one card at a time, and can only talk when both say yes.

![Pairoq](apps/web/src/app/opengraph-image.jpg)

## Try it

Choose **Try it** in the top bar. No account is needed: you get a made-up candidate and a made-up shop, so you can like a job, switch sides and answer it. Everything in a visit is private and is removed after a day.

Jobs and people marked **Example** are made up.

## What it does

- **Matching:** like or pass on jobs and candidates. Each card shows pay, hours and why it could suit you.
- **Chat:** opens only after both sides like each other, with interview invites.
- **Both sides in one account:** look for work, hire, or do both.
- **Accounts:** email verification, password reset, and limits on sign-in attempts.

Account settings, blocking and reporting work on the server and have tests. Their screens are still to come.

## Built with

Next.js, React, TypeScript, Tailwind CSS, Three.js, Prisma and PostgreSQL. The app is in [`apps/web`](apps/web).

## Run it on your computer

You need Node.js 22 and a PostgreSQL database on your computer. Create `apps/web/.env`:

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

Open http://localhost:3000.

## Tests

`npm test` in `apps/web` checks accounts, privacy and matching against a running app and a local database. The steps are in [`scripts/ci-tests.sh`](scripts/ci-tests.sh), and GitHub runs them on every push.

## Contributing

Pairoq started as a class team project. See [CONTRIBUTING.md](CONTRIBUTING.md).
