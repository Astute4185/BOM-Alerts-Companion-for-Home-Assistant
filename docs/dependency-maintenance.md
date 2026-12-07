# Dependency maintenance

Dependabot checks npm, both Python test requirements directories and GitHub
Actions every Monday at 09:00 Brisbane time. Security updates can arrive
outside this schedule. Updates are deliberately not grouped, to keep each
pull request independently reviewable.

## One-time repository setup

1. In Settings → General → Pull Requests, enable **Allow squash merging**
   and **Allow auto-merge**.
2. Protect `main` with a branch protection rule or ruleset. Require a pull
   request and require both existing CI jobs to pass before merging:
   `check` (Foundation checks, including browser tests) and `notification`
   (Blueprint checks). Select the actual check names shown by GitHub after
   a successful PR run. Require the branch to be up to date and do not
   configure bypass access for the workflow. Keep the merge method compatible
   with squash merging. Do not require the release or HACS scheduled jobs on PRs.
3. For fully unattended updates, do not require a human approval on this
   branch. If approvals are required, they must still be supplied; the workflow
   deliberately does not auto-approve or bypass reviews.
4. In Settings → Security (Advanced Security or Code security, depending on
   the UI), enable Dependabot alerts and security updates.
5. Only after the required checks are active, in Settings → Secrets and
   variables → Actions → Variables, create the repository variable
   `DEPENDABOT_AUTOMERGE` with value `true`.

The opt-in variable is intentionally unset by default. Do not enable it on an
unprotected branch. If using a merge queue, this workflow may need a separate
GitHub App token; the current workflow assumes ordinary squash auto-merge.

## Behaviour

The metadata-only workflow uses the trusted base-branch definition and does
not check out, build or execute pull request code with write permissions.
Only non-draft Dependabot PRs from the same repository targeting `main` qualify.
An individual patch or minor update can be queued for squash auto-merge. Major,
unknown and grouped updates require manual review. Existing CI still runs with
read permissions, and failed checks block merging. No personal token is needed
under the standard repository permissions model.

Dependabot does not create a release or version tag. A maintainer still
publishes a new version when ready to distribute changes through HACS.

To pause new automatic merge requests, set `DEPENDABOT_AUTOMERGE` to `false` or
delete it. Disable auto-merge individually on any PR that was already queued.
If a PR was opened before the switch was enabled, reopen it or let Dependabot
refresh it to trigger the workflow again.
