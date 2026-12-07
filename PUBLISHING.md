# Publishing

Repository: <https://github.com/mm-lab-dev/azdo-sprint-team-pulse>
Publisher: `mm-lab`. Extension ID: `azdo-sprint-team-pulse`. Initial version: `0.1.0`.

1. Run the checks in [TESTING.md](TESTING.md) and review screenshots, README, changelog and third-party notices.
2. Run `npm run package:vsix`. The candidate remains private (`public: false`). Inspect the allowlisted archive and SHA-256 under `artifacts/`.
3. Share/install the candidate in a test organization and complete the real-host acceptance checks.
4. After acceptance, decide the release version and Marketplace visibility, update package/manifest/changelog together, then explicitly upload/publish the approved VSIX. Packaging alone never uploads it.

The Git repository uses a repo-local public identity for both author and committer:

```text
mm-lab <48000560+mm-lab-dev@users.noreply.github.com>
```

Before pushing, inspect `git log --format=fuller` and `git diff --cached`, including binary screenshots. Do not commit `.cache/`, artifacts, business data or credentials. Do not rewrite remote history or publish a Marketplace release as a side effect of a local build.
