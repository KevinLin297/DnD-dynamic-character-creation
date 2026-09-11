# Repository Agent Instructions

## Repository Architecture and Ownership

- `client/` owns the React 19, TypeScript, and Vite frontend. Client UI, browser-side data access, hooks, reducers, styles, and client tests belong here.
- `server/` owns the Express API, authentication middleware, controllers, routes, services, Supabase server access, and server tests.
- `client/Dockerfile`, `server/Dockerfile`, and the root container configuration own container packaging.
- `.github/workflows/` is existing validation-only CI. The manual feature pipeline must not modify CI configuration.
- Keep client/server boundaries explicit. Secrets and service-role operations remain server-side.

## Manual Feature Pipeline

When the user asks to run the feature pipeline, the primary Codex agent is the coordinator. It must run these stages sequentially:

1. Give the feature request and relevant repository context to `feature_planner`.
2. Check that the planner produced requirements, affected components, an implementation sequence, risks, acceptance criteria, and a validation plan. If the plan is blocked or materially incomplete, stop with a blocker report.
3. Give the original request and the approved plan to exactly one `feature_builder`.
4. Give `feature_reviewer` the original request, approved plan, current diff, and the builder's validation evidence.
5. If the reviewer reports blocking findings, send those findings back to the same builder, then ask the reviewer to recheck the result.
6. Allow at most two builder-fix/reviewer-recheck cycles after the initial review. If blocking findings remain, stop and report them instead of continuing.
7. Return a final report for human review.

Version 1 is sequential. Do not run multiple write-capable agents concurrently. Read-only exploration may be parallelized only if it does not disrupt this stage order.

## Write Authority

- Only `feature_builder` may modify repository files during a feature-pipeline run.
- The primary coordinator, `feature_planner`, and `feature_reviewer` are read-only and must not edit files.
- The builder may implement only the approved feature plan and reviewer-requested fixes that are necessary to satisfy that plan.
- If a needed change falls outside the approved plan, stop and report it rather than silently expanding scope.

## Worktree and Git Safety

- Inspect the worktree before implementation and preserve all unrelated tracked and untracked changes.
- Never discard, overwrite, reformat, or incorporate unrelated user work.
- Never use destructive Git operations such as `git reset --hard`, `git checkout --`, `git restore`, or `git clean` on user work.
- Do not commit, create or switch branches, push, open or update pull requests, deploy, release, schedule work, or modify CI.
- Do not write to external services, issue trackers, hosted repositories, databases, or production systems.
- Do not add real credentials or secrets. Never commit `.env` files or expose secret values in output.

## Required Validation

Run checks that match the files changed. Do not claim a check passed unless its command completed successfully.

- For client changes, run from `client/`: `npm run lint`, `npm test`, and `npm run build`.
- For server changes, run from `server/`: `npm test`.
- For server container changes, run from the repository root: `docker build --file server/Dockerfile --tag dnd-server:pipeline-check server`.
- For client container changes, run from the repository root: `docker build --file client/Dockerfile --tag dnd-client:pipeline-check --build-arg VITE_API_URL=/api --build-arg VITE_SUPABASE_URL=https://example.supabase.co --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=ci-placeholder client`.
- If a required check cannot run because of authentication, missing approvals, missing tooling, unavailable services, or another environmental problem, report the exact blocker. Do not broaden permissions or substitute an unrelated check.

## Review Standard

The reviewer evaluates the request, plan, diff, and test evidence for:

- functional correctness and acceptance-criteria coverage;
- client/server ownership and API-boundary consistency;
- security, authentication, authorization, data exposure, and secret handling;
- regressions, error handling, and unintended changes;
- missing or inadequate tests and validation.

The reviewer must return `REVIEW_PASS` only when no blocking findings remain. Otherwise it returns `REVIEW_BLOCKED` with actionable findings and file locations.

## Completion and Blockers

The coordinator's final response must clearly separate:

- completed changes;
- validation commands and outcomes;
- review status;
- remaining blockers or follow-up items.

Stop with a concise blocker report if authentication expires, a required approval cannot be surfaced, validation is blocked by the environment, the planner cannot produce a safe plan, or blocking review findings remain after the two allowed fix/recheck cycles. Never respond to a blocker by granting broader access or performing a prohibited external action.
