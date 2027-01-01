# Contributing

Set the app up with the steps in the [README](README.md#run-it-on-your-computer).

1. Branch from `main`.
2. Before you open a pull request, run the same checks as GitHub, with a local `DATABASE_URL`:

   ```bash
   bash scripts/ci.sh
   bash scripts/ci-tests.sh
   ```

3. Say what changed and how you checked it. Add a screenshot if a screen looks different.

Pull requests are squashed into `main`, and every merge goes live. If you changed the database, run `npx prisma migrate deploy` on the live one before merging.
