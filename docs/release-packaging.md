# HACS packaging and release workflow

This development milestone packages the dashboard card as a HACS Dashboard repository.
It does not install the upstream Bureau of Meteorology integration or the notification
blueprints through HACS. The two blueprints remain separate Home Assistant imports.

## Release contract

- The root `hacs.json` identifies the released `bom-alerts-card.js` and Australian audience.
- The JavaScript is built from the tagged source and attached to a GitHub Release. It is
  not committed to `main`. The unbuilt default branch is hidden from HACS version selection.
- The release also contains the two unchanged blueprint YAML files as optional downloads.
  The tagged repository files can still be imported through the native blueprint GUI.
- The Git tag (`vMAJOR.MINOR.PATCH`) is the distribution version. The private npm package
  version is not used for HACS updates; the card build ID identifies compiled content.
- A `v0.x.y` tag creates a normal, installable GitHub Release, with a development-release
  notice. This intentionally exercises the normal HACS install/update route without
  requiring prerelease settings. It is not a production-readiness claim. Do not publish
  `v1.0.0` until the remaining release gates have passed.

## Prepare the repository

1. Confirm all preceding feature PRs are merged into `main`, including v0.7's river-height
   module and v0.8.1's date and safety advice changes.
2. Confirm GitHub Actions are enabled. The release job needs `contents: write` on its
   GitHub-provided token; no personal access token or other secret is required.
3. Confirm the repository is public, has a description and topics, and Issues are enabled.
   Before making it public, review repository history for private traces, credentials,
   restricted BOM bulletin text or graphics and other sensitive material.
4. Run the existing local quality gates and merge the packaging PR:

   ```bash
   npm ci
   npm run check
   python -m pip install -r tests/blueprints/requirements.txt
   python -B -m unittest discover -s tests/blueprints -v
   ```

## Publish the first test release

From the repository root, after merging:

```bash
git switch main
git pull --ff-only
git status --short
git tag -a v0.9.1 -m "HACS installation test release"
git push origin v0.9.1
```

Use an unused version tag, and do not tag a dirty worktree. The tag must refer to a commit
already merged into `main`. The **Publish release** workflow first runs the Node quality
gates (including compilation and bundle registration) and Python blueprint tests. Only
if these succeed does a separate publishing job attach the three tested assets and create
the release. Ordinary branch pushes and PRs cannot publish a release. The tag is not itself
proof that a release exists.

In GitHub, inspect Actions → Publish release, then Releases → v0.9.1. Confirm the release
has these three named assets (in addition to GitHub's automatic source archives):

- `bom-alerts-card.js`
- `bom-warning-notification.yaml`
- `bom-warning-notifications.yaml`

If a build fails, inspect the workflow logs. Fix defects in a new PR and publish a new
version; do not move an already published tag or replace a released asset. If only the
publishing job fails, check whether a release or draft was created and inspect its assets
before rerunning the failed job. Never publish an incomplete draft.

## Validate and install through HACS

In GitHub Actions, select **HACS validation**, then **Run workflow** on the default branch
once the first release has been published. The same unmodified HACS checks run weekly.
The validator is deliberately independent of publishing: without an initial release,
there is no compiled JavaScript on the default branch to install. Do not use ignored
checks to claim readiness. Missing README screenshots, metadata, or other validator
failures must be addressed before catalogue submission.

In Home Assistant:

1. Back up the current dashboard and record the existing manually installed card resource
   and build ID. Remove only the manually registered resource (not the card configurations)
   before enabling the HACS version, to avoid registering the same custom element twice.
2. Open HACS → menu → Custom repositories. Enter the GitHub repository URL and choose
   **Dashboard**. Add the repository and download the released version.
3. Verify that HACS registered a JavaScript module resource. If it did not, use the resource
   URL shown by HACS to register it once. The HACS-managed folder is determined by the
   repository name; do not assume it matches the old manual installation directory.
4. Refresh the browser. Existing `type: custom:bom-alerts-card` configurations should
   continue to work. Test with the synthetic development warning sensor before switching
   to production warnings. Confirm the console build ID matches the released bundle.
5. Verify the visual editor, all four modes, graphics, flood observations, visibility and
   notification independence. Keep the dev notification automation disabled during UI tests.

Retain the manual runtime as a rollback backup until the HACS version has been verified.
If installation fails, remove the HACS resource, restore the manual resource and refresh.
Use HACS for future version changes; do not leave both resources active. HACS upgrade and
rollback require a second published version and are part of release assurance.

## Remaining gates

The release workflow is not a substitute for native Home Assistant testing. Establish a
supported Home Assistant minimum version from runtime evidence before the production
release; do not guess it in `hacs.json`. Complete security, accessibility, performance,
production sensor and notification checks in v0.9.2. Finish the public README, synthetic
screenshots, blueprint import links and upgrade documentation in v0.9.3. Submit to the
HACS default catalogue only after custom-repository installation works, all HACS checks
pass without ignores and a full release has been published after validation.

References: [HACS Dashboard publishing](https://www.hacs.xyz/docs/publish/plugin/),
[manifest fields](https://www.hacs.xyz/docs/publish/start/),
[HACS validation action](https://www.hacs.xyz/docs/publish/action/),
[default catalogue inclusion](https://www.hacs.xyz/docs/publish/include/).
