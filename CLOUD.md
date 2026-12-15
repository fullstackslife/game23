# Continue this project in the cloud

**Source of truth:** GitHub — not a fixed folder on your PC. After this repo is pushed, any machine (or Cursor Cloud Agent) can clone it and keep working.

| What | URL |
|------|-----|
| **Clone (HTTPS)** | `https://github.com/fullstackslife/game23.git` |
| **GitHub repo** | https://github.com/fullstackslife/game23 |
| **Live game (GitHub Pages)** | https://fullstackslife.github.io/game23/ |

## GitHub Pages (one-time setup)

The first deploy **failed** until Pages is enabled on the repo:

1. Open **Settings → Pages → Build and deployment**.
2. Set **Source** to **GitHub Actions** (not “Deploy from a branch”).
3. Re-run **Actions → Deploy to GitHub Pages → Run workflow** (or push to `main`).

**Private repo note:** GitHub Pages on private repos needs a paid GitHub plan (Pro/Team). On a free account, either make the repo **public** or host on **Vercel / Railway** instead (static `dist/`; `vercel.json` is already in-tree).

The workflow `.github/workflows/deploy-pages.yml` builds with `VITE_BASE=/game23/` and publishes `dist/`.

## Work without `Desktop\game23`

### Option A — Cursor on another machine

```bash
git clone https://github.com/fullstackslife/game23.git
cd game23
npm install
npm run dev
```

Open the cloned folder in Cursor. Your old Desktop path is optional; pull `origin/main` before you work.

### Option B — Cursor Cloud / Background Agent

1. Sign in to Cursor with GitHub access to `fullstackslife/game23`.
2. **File → Open from GitHub** (or start a **Cloud** / **Background Agent** task) and choose **`fullstackslife/game23`**.
3. In the agent chat, say what to do next (features, bugs, deploy). The agent runs on a remote VM against a fresh clone of this repo.
4. Commits and PRs land on GitHub; enable **GitHub Actions** on the repo so Pages deploys after merges to `main`.

Tips:

- Pin **`main`** and this repo URL in the agent so context stays tied to GitHub.
- Local `C:\Users\brian\Desktop\game23` can stay as a convenience clone — `git pull` to sync, or delete it once you are comfortable working from cloud clones only.

## Quick commands

```bash
npm install          # once per clone
npm run dev          # local playtest
npm run build        # production build (use VITE_BASE=/game23/ for Pages parity)
```

See **README.md** for controls, maze TD mechanics, and deploy notes.