# Local development — Phase 1

## Prerequisites

- Git, VS Code and Node.js 24 LTS recommended (Node 22 also supported for this foundation).
- Open the cloned `Astute4185/ha-bom-alerts-extended` repository in VS Code, not the archive or its parent directory. If `code` is on PATH, run `code .` from the repository root.
- If prompted, review and trust the workspace. Install recommended extensions from the Extensions view (`@recommended`): YAML, EditorConfig and GitHub Pull Requests. TypeScript support is already built into VS Code.

## Apply this package

Extract the ZIP into a temporary folder first. Review existing `.gitignore`, `package.json`, `.vscode` and CI files before copying the package contents into the repository root. If you already ran `npm init` or installed Lit, Vite or Vitest, keep any dependencies/scripts you need and merge the supplied package fields; do not overwrite unrelated changes. Existing `README.md` and `LICENSE` are deliberately not replaced. Optional project introduction below.

Keep the package `type` set to `module`, the supplied check scripts and TypeScript dependency. The first phase uses Node's built-in test runner; Lit/Vite can be added or kept for the card phase. No separate test runner is required yet.

Run from the VS Code integrated terminal (PowerShell or bash):

```sh
node --version
npm --version
git status --short
npm install
npm run check
```

`npm install` creates or updates `package-lock.json`. Commit the resulting lockfile, not `node_modules`. CI uses `npm ci`, so the lockfile must be committed before pushing. No registry connection was available in the generation environment, so a lockfile was not fabricated.

Use `Ctrl+Shift+P` (macOS: `Cmd+Shift+P`), run **TypeScript: Select TypeScript Version**, then **Use Workspace Version** after npm installation. `Ctrl+Shift+B` runs all checks; **Tasks: Run Task** provides individual typecheck and test commands. The Problems panel shows compiler errors and the terminal shows test results. `npm run check` is the same entry point used by CI.

## Git workflow

If not already on a feature branch:

```sh
git switch -c feature/project-foundation
```

Review and stage only the intended files (including any merged changes to shared files):

```sh
git status --short
git diff
git add .gitignore .editorconfig .vscode .github/workflows/ci.yml package.json package-lock.json tsconfig.json tsconfig.test.json src tests docs/development.md docs/data-schema.md
git diff --cached --stat
git commit -m "Establish BOM Alerts Extended project foundation"
git push -u origin feature/project-foundation
```

Open a pull request into `main` and check the Foundation checks workflow. If the branch already exists, switch to it instead of recreating it. The project is not installable through HACS yet; no card bundle, automation or notification script is delivered in this phase.

## Suggested README introduction

**BOM Alerts Extended for Home Assistant** is an independent companion to the Bureau of Meteorology integration, providing GUI-configurable warning notifications, automations and dashboard cards. It is not an official Bureau of Meteorology product or a replacement integration. Native Home Assistant dashboards are the primary target; Bubble Card and other custom layouts are optional compatibility targets.

## Next feature

After the foundation PR passes, start `feature/notification-template` (v0.2). Keep recipients and dashboard destination in the calling automation; design the reusable notification script to receive the warning and routing inputs. Validate actual Home Assistant blueprint and Companion App capabilities before implementing those features.
