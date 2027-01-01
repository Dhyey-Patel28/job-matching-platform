# Contributing to Pairoq

Thanks for taking a look. Bug reports, ideas and small fixes are all welcome.

**Not sure where to start?** Open the [live app](https://pairoq.vercel.app), choose **Try it**, and play both sides for a minute. If something confuses you, that is already worth [an issue](https://github.com/Dhyey-Patel28/pairoq/issues/new/choose).

## Make a change

1. Set the app up with the steps in the [README](README.md#run-it-on-your-computer).
2. Branch from `main`.
3. Before you open a pull request, run the same checks as GitHub, with a local `DATABASE_URL`:

   ```bash
   bash scripts/ci.sh
   bash scripts/ci-tests.sh
   ```

4. Say what changed and how you checked it. Add a screenshot if a screen looks different.

## Find your way around

| You want to change | Look in |
| --- | --- |
| A screen | [`apps/web/src/app`](apps/web/src/app) |
| A card, button or dialog | [`apps/web/src/components`](apps/web/src/components) |
| Who can see or do what | [`apps/web/src/server`](apps/web/src/server) |
| The database | [`apps/web/prisma`](apps/web/prisma) |

## Three rules the app keeps

- **Nobody is contacted before both sides say yes.**
- **Nothing is guessed about a person.** A card shows only what someone wrote.
- **Made-up jobs and people are always marked "Example".**

Pull requests are squashed into `main`, and every merge goes live. If you changed the database, run `npx prisma migrate deploy` on the live one before merging.
