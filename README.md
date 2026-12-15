# girlrobot-back

REST API backend for the girlrobot blog/CMS. Built with Express 5, Mongoose, and TypeScript, running via `tsx` with no separate build step.

## Stack

- Node.js + TypeScript (ES modules, `tsx` runner)
- Express 5
- MongoDB via Mongoose
- JWT authentication + bcrypt
- Multer for file uploads
- Helmet for security headers
- Docker + docker-compose

## Getting started

### Prerequisites

- Node.js 20+
- pnpm
- MongoDB (or use Docker)

### Local dev

```bash
pnpm install
cp .env.example .env   # fill in the values
pnpm dev               # starts on port 3001
```

### With Docker

```bash
docker compose up -d   # starts app + mongo
pnpm seed              # seed posts + admin user (ADMIN_PASSWORD env var required)
```

> `docker compose restart` does **not** rebuild the image or reload env vars. After code or env changes, run:
> ```bash
> docker compose build app && docker compose up -d
> ```

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Run with tsx (hot reload via tsx watch) |
| `pnpm seed` | Create admin user from `ADMIN_PASSWORD` env var |
| `pnpm export` | Dump all posts to `data/posts.json` |
| `pnpm clean` | Remove uploads and reset data |
| `pnpm compress-uploads` | One-time migration of existing uploads to resized WebP: dry run by default; `--apply` converts and rewrites database paths, `--rollback` undoes it, `--purge --yes` deletes the saved originals |

New image uploads are resized (longest side 2000px) and converted to WebP automatically. GIF and ICO files are stored untouched. Uploaded files are served with a one-year cache header.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Secret for signing JWTs (server exits if missing) |
| `PORT` | No | Port to listen on (default: 3001) |
| `ADMIN_PASSWORD` | Yes (seed) | Admin user password for `pnpm seed` |
| `CORS_ORIGIN` | Yes (browsers) | Comma-separated allowed origins. When empty, no cross-origin browser requests are allowed |
| `UPLOADS_DIR` | No | Where uploaded files are stored (default: `uploads`) |
| `SPOTIFY_CLIENT_ID` | No | Spotify OAuth app client ID |
| `SPOTIFY_CLIENT_SECRET` | No | Spotify OAuth app client secret |
| `SPOTIFY_REFRESH_TOKEN` | No | Spotify refresh token |
| `STEAM_API_KEY` | No | Steam Web API key (Steam ID configured via CMS settings) |
| `TWITCH_CLIENT_ID` | No | Twitch app client ID (username configured via CMS settings) |
| `TWITCH_CLIENT_SECRET` | No | Twitch app client secret |
| `BLIZZARD_CLIENT_ID` | No | Battle.net API client ID (WoW Forever character widget) |
| `BLIZZARD_CLIENT_SECRET` | No | Battle.net API client secret (the character itself is set in the CMS settings) |

## API

REST API covering posts, pages, tags, settings, polls, visits, media uploads, and widgets (Spotify now-playing, Steam now-gaming, Twitch live status, WoW Forever character). Write operations require a JWT bearer token. Static files in `uploads/` are served at `/uploads/*`.

## Deployment

Runs on a VPS via Docker, proxied by nginx with Let's Encrypt SSL. The `uploads/` directory is persisted via a bind mount so files survive container rebuilds.
