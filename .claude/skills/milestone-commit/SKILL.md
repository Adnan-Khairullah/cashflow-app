---
name: milestone-commit
description: Commit finished work to git, but only when something major for the project is done and tested. Use after completing a whole feature, a stage from docs/PRD.md, a serious bug or security fix, or a database change with the code that uses it, and whenever the user says "commit". Do not use after small edits such as colours, wording, one-line fixes, or half-finished work.
---

# Milestone commit

The user wants a short history where every commit is a real step forward. Small changes wait and go in with the next major one.

## Is it major?

Commit when the work is one of these:
- A feature someone can now use from start to finish
- A finished stage or launch item from `docs/PRD.md`
- A fix for something that lost data, exposed data, or stopped people working
- A database change together with the code that needs it

Don't commit for colours, spacing, wording, renames, comments, a single small fix, or work that is still in progress. Leave those changes uncommitted and carry on. Mention at most once that they're waiting.

If you can't describe it as "People can now..." or "The app no longer...", it isn't major yet.

If the user asks for a commit directly, do it whatever the size. They decide.

## Before committing

1. Run the tests. If any fail, or can't run, don't commit. Say why.
2. Read `git status` and the full diff. Leave out anything unrelated, and changes the user made that you don't recognise; ask about those.
3. Make sure no secrets are included: no `.env`, no `sb_secret_` keys, no passwords for real accounts. If you find one, stop and tell the user.
4. If you're on `main`, create a branch named after the milestone, such as `payouts`. Pushing `main` can put the site live on Vercel.

## Commit

- One commit per milestone. Stage files by name, not with `git add .`.
- First line: what people can do now, under 70 characters, such as "Let laborers cancel a bill before review".
- Then a few short bullets for the main parts, including any database change that must be run.

## After

Tell the user in one or two sentences what was committed and on which branch.

Never push, merge, deploy, or rewrite old commits as part of this skill. Ask for each of those separately.
