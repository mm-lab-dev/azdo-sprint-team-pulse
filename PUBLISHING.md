# Publishing

Repository: <https://github.com/mm-lab-dev/azdo-sprint-team-pulse>
Publisher: `mm-lab`. Extension ID: `azdo-sprint-team-pulse`. Initial version: `0.1.0`.

1. Run the checks in [TESTING.md](TESTING.md) and review screenshots, README, changelog and third-party notices.
2. Run `npm run package:vsix`. The manifest is configured for a public Marketplace listing (`public: true`). Inspect the allowlisted archive and SHA-256 under `artifacts/`. The npm package remains `private: true` to prevent accidental npm publication; this does not control Marketplace visibility.
3. Complete the real-host acceptance checks before uploading the public package. If an isolated private validation package is needed, build it with a separate validation publisher/extension identity.
4. After acceptance, update package/manifest/changelog together as needed, then explicitly upload/publish the approved public VSIX. Packaging alone never uploads it.

The Git repository uses a repo-local public identity for both author and committer:

```text
mm-lab <48000560+mm-lab-dev@users.noreply.github.com>
```

Before pushing, inspect `git log --format=fuller` and `git diff --cached`, including binary screenshots. Do not commit `.cache/`, artifacts, business data or credentials. Do not rewrite remote history or publish a Marketplace release as a side effect of a local build.
