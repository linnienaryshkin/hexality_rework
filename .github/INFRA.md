# Infrastructure

```mermaid
flowchart TD
    subgraph AWS["AWS"]
        R53["Route 53\nCNAME hexality\n→ linnienaryshkin.github.io"]
    end

    subgraph GitHub["GitHub"]
        direction TB
        REPO["linnienaryshkin/hexality_rework\nmain branch"]
        subgraph Actions["GitHub Actions (.github/workflows/deploy.yml)"]
            direction LR
            QG["quality-gates\ntsc · lint · vitest"]
            BUILD["build\nnpm run build → dist/\n+ public/CNAME"]
            DEPLOY["deploy\nactions/deploy-pages@v4"]
            QG --> BUILD --> DEPLOY
        end
        PAGES["GitHub Pages\nlinnienaryshkin.github.io/hexality_rework\nTLS via Let's Encrypt"]
        REPO -->|push to main| Actions
        DEPLOY --> PAGES
    end

    USER["Browser"]
    USER -->|"https://hexality.linnienaryshkin.net"| R53
    R53 -->|resolves to| PAGES
```

## Hosting

The app is deployed to **GitHub Pages** and served at `https://hexality.linnienaryshkin.net/`.

The domain `linnienaryshkin.net` is managed in [AWS Route 53](https://us-east-1.console.aws.amazon.com/route53/v2/hostedzones?region=eu-north-1#ListRecordSets/Z02699739LNDKMQW7VSS). A single DNS record routes the subdomain to GitHub's servers:

| Type | Name | Value |
|------|------|-------|
| CNAME | `hexality` | `linnienaryshkin.github.io` |

GitHub automatically provisions and renews a TLS certificate for the custom domain via Let's Encrypt. HTTPS is enforced in the repository's [Pages settings](https://github.com/linnienaryshkin/hexality_rework/settings/pages).

## Deployment pipeline

Every push to `main` runs `.github/workflows/deploy.yml`, which has three sequential jobs:

1. **quality-gates** — type-checks (`tsc --noEmit`), lints, and runs the full test suite. The build never starts if any of these fail.
2. **build** — runs `npm run build`, producing the `dist/` directory, then uploads it as a Pages artifact.
3. **deploy** — publishes the artifact to GitHub Pages via `actions/deploy-pages@v4`.

## CNAME file

`public/CNAME` contains the single line `hexality.linnienaryshkin.net`.

Vite copies everything in `public/` verbatim into `dist/` during the build, so the file is present in every deployment artifact.

GitHub Pages reads this file from the deployed content to know which custom domain to serve. Without it, GitHub has no record of the domain mapping and returns 404 for requests to `hexality.linnienaryshkin.net`. If the domain is configured only through the GitHub UI (Settings → Pages), it is wiped on the next deployment because the action replaces the entire deployed content with the new `dist/`. Keeping the file in the repo ensures the mapping survives every deploy.
