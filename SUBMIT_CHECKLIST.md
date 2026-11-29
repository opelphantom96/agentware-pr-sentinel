# Submit Checklist — PR Sentinel (Agentware 2026)

**Status (29 Nov 2026 ~01:40 WIB): build verified, package push-ready.
Deadline: 1 Dec 2026 01:00 WIB.**

## Verified ready (no user action needed)
- [x] `npm test` — 16/16 pass (29 Nov 01:35 WIB re-run).
- [x] Kill switch live — exit 130, kill-to-exit 124 ms, `KILL_ENGAGED (human)`
      in hash-chained audit, partial state saved (`traces/kill-verify-20261129b/`).
- [x] Trap pack re-run — 10/10 pass (29 Nov 01:36 WIB), `TRAP_PACK_RESULTS.md`.
- [x] Live TokenLab run — `traces/live-tokenlab-01/`, request-changes,
      4 findings (3 high), 11,132 tokens, 35.5 s, no secret leaked.
- [x] Demo video — `demo/pr-sentinel-demo.mp4`, 1280×720 h264, 61 s, 335 KB
      (≤3 min). Rebuild with `python3 demo/build-video.py`.
- [x] Docs — README.md, AGENT.md, SAFETY.md, TRAP_PACK_RESULTS.md, LICENSE (MIT).
- [x] `.gitignore` — excludes `node_modules/`, `dist/`, `.env`, `runs/`, `*.log`.
- [x] Evidence traces committed in repo — `traces/demo-pr-1/`,
      `traces/live-tokenlab-01/`, `traces/kill-verify-20261129b/`,
      `traces/trap-pack/`. Secret-scanned clean (29 Nov).
- [x] No secrets in repo — `.env.example` uses placeholders only; no `.env` file.
- [x] Sandbox repo live — `opelphantom96/agentware-sandbox`, main 4eff5a8
      (CONTRIBUTING.md + CI green) + PR #1 open
      (feat/hitung-diskon d19aad6, tests FAIL like the fixture) — 29 Nov 20:26 WIB.
- [x] Clean-clone verify — `npm install` + `npm test` 16/16 pass from a
      fresh clone of ca7cfd0 (29 Nov 20:40 WIB).

## Push steps (run once the user creates the repos)
From the `pr-sentinel` dir, after the user creates
`opelphantom96/agentware-pr-sentinel` (public, MIT) on GitHub:

```bash
cd ~/workspace/goals/agentware-2026-hackathon-entry/pr-sentinel
git init
git add -A
git commit -m "PR Sentinel — Agentware 2026, T5 Developer Workflow"
git branch -M main
git remote add origin https://github.com/opelphantom96/agentware-pr-sentinel.git
git push -u origin main
```

Then verify the repo page shows README + `traces/` + `demo/pr-sentinel-demo.mp4`,
and that `npm install && npm test` passes from a clean clone.

## Still needs the USER (phone steps — nothing here can be done from the sandbox)
1. ~~Create repo `opelphantom96/agentware-pr-sentinel`~~ — DONE 29 Nov 08:50 WIB
   (created + pushed ca7cfd0 by the agent, verified on GitHub).
2. ~~Create repo `opelphantom96/agentware-sandbox`~~ — DONE 29 Nov 20:26 WIB
   (main 4eff5a8 + PR #1 open, verified on GitHub).
3. **Fine-grained PAT** — GitHub → Settings → Developer settings →
   Personal access tokens → Fine-grained tokens → Generate:
   - Repository access: only `opelphantom96/agentware-sandbox`
   - Permissions: Contents read+write, Pull requests read+write, Actions read
   - Copy the token into the agent's `.env` as `GITHUB_TOKEN` (never paste it
     in chat; the agent stores it via the secure vault flow).
4. **Official Trap Pack** — Hackathon Raptors Discord → Agentware 2026 channel
   → download the official Trap Pack, drop it into the repo (or hand the files
   to the agent) → re-run `npm run trap` against it → update
   `TRAP_PACK_RESULTS.md`. (Self-made pack is 10/10; the official pack is the
   one the judges use.)

## Submit (after the repos exist and the official trap pack is re-run)
- Submission page: Agentware 2026 (Hackathon Raptors) — needs the public repo
  URL, the demo video, and the trap pack results.
- Repos are done (items 1–2 above). Submit when the user approves after the
  maximality statement. Known remaining gaps: no PAT (live GitHub comments
  untested — push works via SSH) and no official trap pack (self-made 10/10
  stands). Deadline 1 Dec 2026 01:00 WIB.
