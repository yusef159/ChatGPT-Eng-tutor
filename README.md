# English Coach

A private English practice journal for lessons saved by ChatGPT Live. It reads the existing `public.learning_sessions` table in the `english-coach` Supabase project. React, TypeScript, Vite, Tailwind, adapted shadcn/ui components, Recharts and TanStack Query power the frontend. An Express backend serves the application and uses the official Supabase SDK. The app requires no OpenAI API key.

## Local development

Use Node.js 24 LTS and npm. In PowerShell, run:

```powershell
Copy-Item .env.example .env
npm ci
```

Fill in `SUPABASE_SERVICE_ROLE_KEY` with your existing project's backend-only secret key or legacy `service_role` key. Keep `.env` on the host and outside version control.

```sh
npm run dev
```

Open `http://localhost:5173`. Vite proxies API requests to the local backend on port 3000. To run the production build locally:

```sh
npm run build
npm start
```

Open `http://localhost:3000`. The health probe at `/healthz` checks that the HTTP process is running. The dashboard reports the status and time of the latest lesson read.

## Supabase schema

The additive migration in `supabase/migrations` is recorded on project `fatohxbpvxhbdtejtkmc`. For another database that already has the same lesson schema, apply that migration once through your usual migration workflow or the Supabase SQL editor. It adds settings, earned achievements, grammar and pronunciation review activity, and vocabulary review history. The app only reads the lesson table. The four dashboard tables have RLS enabled, browser roles have no access, and the backend role has only the table privileges needed for the requested operations. The key itself is privileged at the project level and belongs only on the server.

### Saving lessons

Complete an English conversation with ChatGPT Live. Ask your coach to save the actual date, duration, topic and feedback to the existing table through your established Supabase connection. Real completed lessons should have `is_test = false`. Leave unavailable scores null and keep the evidence source and rubric version accurate. Open the dashboard and use Refresh after a save. Existing test sessions are visible in Lesson History when developer diagnostics is enabled.

## Raspberry Pi 5

Use 64-bit Raspberry Pi OS and Docker Engine with the Compose plugin. Copy the project to the Pi, then configure the private deployment:

```sh
uname -m
cp .env.example .env
chmod 600 .env
```

Check that `uname -m` reports `aarch64`. Edit `.env` with the Supabase key. Keep `PORT=3000` for the URL below. Compose publishes that port on the Pi’s network interfaces, including Wi‑Fi or Ethernet. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

Open `http://<raspberry-pi-lan-ip>:3000` from your iPad, iPhone, or PC on the same trusted LAN. For example, if the Pi’s LAN IP is `192.168.1.20`, open `http://192.168.1.20:3000`. Docker should list `0.0.0.0:3000->3000/tcp` and, where supported, the IPv6 binding. Keep router port forwarding for this port off for private LAN access. The container runs as a non-root user with a read-only filesystem and needs outbound HTTPS to Supabase.

The dashboard opens directly. Anyone who can reach the published port can view lessons and change progress or settings, so limit access to devices on your trusted network.

### iPhone and iPad Home Screen

Open English Coach in Safari using the Pi’s LAN address. In Safari’s Share menu, choose **Add to Home Screen**, turn on **Open as Web App** if that switch appears, then tap **Add**. Launch the new English Coach icon from your Home Screen. It opens in its own window and still needs a connection to the Pi. The same steps are available in the dashboard under **Settings → Add to Home Screen**. [Apple’s Home Screen guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

### Deploy from GitHub Actions

Each push to `main` runs **Deploy to Raspberry Pi**. The runner joins your tailnet, sends the pushed Git revision over SSH, builds on the Pi, and waits for the Compose health check. If a new container fails that check, the workflow attempts to restore the previous release deployed by this workflow. The deployment can also be run manually from the Actions tab on `main`.

In **Settings → Secrets and variables → Actions → Secrets**, add the secrets to this repository:

| Secret | Value |
| --- | --- |
| `PI_HOST` | Pi Tailscale IP or MagicDNS name |
| `PI_PORT` | SSH port, default `22` if omitted |
| `PI_USER` | Pi account with access to Docker and Compose |
| `PI_SSH_KEY` | SSH private key for that account, usable without an interactive passphrase |
| `TS_AUTH_KEY` | Reusable, ephemeral, tagged Tailscale auth key for the runner |

The Pi must already be on your tailnet, and the runner’s Tailscale tag needs access to the Pi’s SSH port. Install the public half of `PI_SSH_KEY` in the Pi account’s `authorized_keys`. Use the existing OpenSSH service on the Pi for this key-based connection. [Tailscale GitHub Action setup](https://tailscale.com/docs/integrations/github/github-action)

From a trusted session on the Pi, print its **public** SSH host key using the workflow’s alias:

```sh
awk '{ print "english-coach-pi " $1 " " $2 }' /etc/ssh/ssh_host_ed25519_key.pub
```

Paste that line into a repository **variable** named `PI_KNOWN_HOSTS` under the **Variables** tab. This pins the Pi’s identity, including when `PI_PORT` is customized.

The workflow uses `$HOME/english-coach` on the Pi. Before the first push, place your existing application `.env` there, or create it from `.env.example` and fill it in on the Pi. Restrict its permissions with `chmod 600`. To reuse a different directory, set the optional repository variable `PI_DEPLOY_PATH` to its absolute Pi path. If you already run this stack manually, set `PI_COMPOSE_PROJECT` to the project name in `docker compose ls` so the first automated deployment updates that stack. The default is `english-coach`.

The Supabase key stays in that Pi-local `.env`. Code releases are stored under `releases/`, and `current` points to the last release that passed the container health check. Older release directories and images remain available on the Pi. The workflow uses the existing Supabase schema.

## How the numbers work

- **Scores.** Each skill mean uses available 0–100 scores with equal weight per lesson. The overall score is the mean of available skill means. The overview uses the newest scored rubric in the selected range and applies the same rubric to the immediately preceding range of equal length. Skill pages use the newest rubric with an assessment for that skill. All-time ranges lack an equivalent prior period. The chart uses daily, Monday-based weekly or monthly buckets based on the chosen span. Assessment scores and pronunciation feedback reflect the evidence recorded by the coach.
- **Practice and streaks.** Actual lesson dates are the calendar source. Multiple lessons on a date add their minutes and count as one practice day. Null durations contribute no recorded minutes. Today can extend yesterday’s streak until the local day ends. Asia/Jerusalem is the default timezone. Changing it affects local “today” and future review dates. Previously recorded lesson and review dates retain their stored dates.
- **Calendar.** Heatmap colors reflect recorded minutes. Goal dots compare each day’s total with the currently configured target. Use the streak highlight to mark consecutive practice dates.
- **Vocabulary.** Terms and meanings are normalized for deduplication. Distinct meanings are kept with their own examples and review state. The first date and related lessons come from official history. Repetition counts represent recorded entries, and vocabulary achievement thresholds count distinct expressions.
- **Achievements and challenges.** Badges use lifetime eligibility and persist on synchronization with a unique key. Personal-best badges require improvement over an earlier score in the same rubric. Weekly challenges run Monday to Sunday. An explicit flashcard review or a completed grammar or pronunciation practice action earns review credit once per item per week. A vocabulary status change alone carries no review credit.

## Verification

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:ui
npm run test:live
```

Unit, API and browser tests use isolated fixtures. Browser tests use the production frontend and a temporary local backend. The live SDK check is read-only and requires the backend key in `.env`. On your Pi, confirm the image architecture and health after building:

```sh
docker image inspect "$(docker compose images -q coach)" --format '{{.Os}}/{{.Architecture}}'
docker compose ps
```

The expected image platform is `linux/arm64`. To build for ARM64 on another host with an ARM64-capable Buildx builder:

```sh
docker buildx build --platform linux/arm64 --load -t english-coach:arm64 .
```

## API

`GET` routes include `/api/dashboard/overview`, `/api/sessions`, `/api/sessions/:id`, `/api/analytics/{grammar,pronunciation,fluency}`, `/api/vocabulary`, `/api/streaks`, `/api/achievements`, `/api/challenges`, `/api/activity` and `/api/settings`. Lesson and vocabulary lists accept one-based `page` and `size`, plus query and sort parameters. Analytics queries accept `range=7|30|90|all` or ISO date bounds `from` and `to`.

Settings are updated through `PATCH /api/settings`. Reviews, achievement synchronization and manual refresh use separate `POST` routes. Writes require a dashboard request header and reject cross-site browser requests. Backend lesson snapshots are cached for 45 seconds and manual refresh fetches a new snapshot.
