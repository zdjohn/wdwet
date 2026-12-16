# Build rules that differ from the plan's agent rules

- **No comments in code.** No code file has comments, SQL included. `pnpm comments:check` enforces it. Notes live in `GLOSSARY.md`, `docs/adr/` and `docs/build/`. The check covers TypeScript, JavaScript, SQL, CSS, shell, TOML, YAML and the ignore files. The deploy wizard's library came from a template with comments; they were stripped, so that file no longer matches its template byte for byte.
- **Log and continue.** The plan tells the building agent to stop and ask on a suspect test or three failures. The user asked for an unattended build, so each such case was logged in `docs/build/decisions.tsv` and the build continued. No smoke test's expected result was changed.
- **Git hooks are not installed.** The plan calls for Husky hooks. The building agent's permission layer refused to create git hooks, so the same checks are exposed as `pnpm hooks:pre-commit` and `pnpm hooks:pre-push`, and `README.md` gives the one-time commands to install them.
- **CI is still a follow-up**, as in the plan.
