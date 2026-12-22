# HACS packaging and release workflow

This project packages the dashboard card as a HACS Dashboard repository.
It does not install the upstream Bureau of Meteorology integration or the notification
blueprints through HACS. The two blueprints remain separate Home Assistant imports.

## Release contract

- The root `hacs.json` identifies the released `bom-alerts-card.js` and Australian audience.
- The JavaScript is built from the tagged source and attached to a GitHub Release. It is
  not committed to `main`. The unbuilt default branch is hidden from HACS version selection.
- The release also contains the two version-matched blueprint YAML files as optional downloads.
  The tagged repository files can still be imported through the native blueprint GUI.
- The Git tag (`vMAJOR.MINOR.PATCH` for stable, or `vMAJOR.MINOR.PATCH-beta.N` for testing) is the distribution version. The private npm package
  version is not used for HACS updates; the card build ID identifies compiled content. Keep the npm package version aligned when preparing a new tag, but no versioned JavaScript filename is needed.
- `v1.2.0-beta.1` is a testing prerelease only, not a production approval. The GitHub release workflow marks `-beta.N` tags as prereleases; an existing stable release stays independent. `v1.0.0` was the original first public release target. Complete the [release assurance checklist](release-assurance.md) before claiming production readiness. Use a new version for changed source; never move an existing published tag or overwrite different published assets.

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

## Publish or repair a release

**If `v1.0.0` already exists with only source archives:** after merging the packaging and assurance changes, open GitHub → **Actions → Publish release → Run workflow**, select the `main` branch and enter `v1.0.0` in the tag field. The workflow checks out that existing tag, builds and tests its source, and attaches missing assets to the existing release. It will not replace an existing asset with different bytes. A draft release is published only after all required assets are present. The tag must already exist, refer to a commit merged into `main` and contain the HACS packaging files. Older tags that predate the browser runner use the original quality gates; their runtime assurance remains outstanding.

**For a new release only:** after merging the desired source and passing all release gates, create and push an unused version tag. Example for a repository without a v1.0.0 tag:

```bash
git switch main
git pull --ff-only
git status --short
git tag -a v1.0.0 -m "Initial public HACS release"
git push origin v1.0.0
```

For this beta, use a new unused tag `v1.2.0-beta.1` and a matching package version instead; the workflow publishes the tagged artifacts as a GitHub prerelease. Confirm the working tree is clean before tagging. Do not create a GitHub release manually; the workflow creates it. Tag pushes run the same pipeline as the manual repair action. For new tagged source containing the browser test runner, browser regressions also run before publication. Ordinary branch pushes and pull requests do not publish a release.

Open GitHub → **Actions → Publish release** and confirm both jobs succeed. Under **Releases**, the selected version must contain these three assets in addition to GitHub's automatic source archives:

- `bom-alerts-card.js`
- `BOM.Alerts.Companion.Send.Warning.Script.yaml`
- `BOM.Alerts.Companion.Monitor.Warnings.Automation.yaml`

If the build fails, inspect the failed step. If a published asset differs from the tagged build, the action fails without replacing it; publish changed source under a new tag. Do not retag or delete an existing release to force a match. Repairing an older tag does not include later main-branch changes. Immutable releases cannot be modified; use a new version if GitHub prevents repairs.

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

The [release assurance checklist](release-assurance.md) records pending native Home Assistant acceptance, version compatibility, HACS installation, and catalogue submission requirements. See the [user installation guide](installation.md) for the supported distribution process.

References: [HACS Dashboard publishing](https://www.hacs.xyz/docs/publish/plugin/),
[manifest fields](https://www.hacs.xyz/docs/publish/start/),
[HACS validation action](https://www.hacs.xyz/docs/publish/action/),
[default catalogue inclusion](https://www.hacs.xyz/docs/publish/include/).
