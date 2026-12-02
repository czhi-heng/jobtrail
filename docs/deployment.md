# Deployment

The live demo runs on **Vercel** with a **MariaDB Cloud** serverless database: free, no server to
look after. The same code also runs as plain Docker containers on any Linux server; the **AWS EC2**
guide further down is that self-hosted option.

## Option A: Vercel + MariaDB Cloud (the live demo)

```
Browser ──> Vercel CDN: the Angular build (frontend/dist)
        └─> /api/* ──> one Vercel Function (api/index.js → Express) ──TLS──> MariaDB Cloud
```

The SPA and the API share one domain, so the httpOnly refresh cookie works exactly as it does behind Nginx.

How the pieces fit:

- [`vercel.json`](../vercel.json) installs both packages, runs `npm run vercel-build` and serves the
  Angular build. Every `/api/*` request goes to [`api/index.js`](../api/index.js), which is the normal
  Express app from `backend/`. Other paths fall back to `index.html` for the Angular router.
- **Migrations** run during the build of a *production* deploy
  ([`scripts/migrate-on-deploy.js`](../scripts/migrate-on-deploy.js)). Preview deploys skip them, so
  they never touch the production database.
- **Nightly demo reset:** Vercel Cron calls `GET /api/v1/internal/reset-demo` at 03:00 Singapore time with
  `Authorization: Bearer $CRON_SECRET`. Without that secret the endpoint returns 404.
- **Backups** are handled by MariaDB Cloud.

### 1. Database

1. Sign up at [cloud.mariadb.com](https://cloud.mariadb.com) and create a **Serverless** database (free).
   Choose the region closest to your Vercel functions (Singapore if available).
2. In its connection settings, note the host, port, user and password, and allow connections from
   anywhere (`0.0.0.0/0`). Vercel functions don't have fixed IP addresses.
3. Create the database: `CREATE DATABASE jobtrail;` in the provider's SQL console (if it isn't created for you).

### 2. Vercel project

1. Sign in to [vercel.com](https://vercel.com) with GitHub → **Add New… → Project** → import `jobtrail`.
2. Leave the framework preset and build settings alone; `vercel.json` sets them.
3. Before the first deploy, add these **Environment Variables** (scope: **Production**):

| Name | Value |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` | from MariaDB Cloud |
| `DB_NAME` | `jobtrail` |
| `DB_SSL` | `true` |
| `DB_POOL_LIMIT` | `2` |
| `JWT_ACCESS_SECRET` | 64+ random characters, e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CRON_SECRET` | another random string, at least 16 characters |
| `CORS_ORIGINS` | your Vercel URL, e.g. `https://jobtrail-xyz.vercel.app` |

4. **Deploy.** The build compiles the API, applies the migrations and builds the Angular app.
5. Create the demo account once (the cron job keeps it fresh after that):
   `curl -H "Authorization: Bearer <CRON_SECRET>" https://<your-app>.vercel.app/api/v1/internal/reset-demo`
6. Open the site and click **Try the demo account**. Every push to `main` now deploys automatically.

Optional, GitHub sign-in: create an OAuth App at github.com/settings/developers with the callback
`https://<your-app>.vercel.app/api/v1/auth/github/callback`, then add `GITHUB_CLIENT_ID`,
`GITHUB_CLIENT_SECRET` and `APP_URL` (the site URL) and redeploy.

### Things that work differently on serverless

- The per-user write limit is counted per function instance, so it is looser than on one server.
  A shared store (Redis, e.g. Upstash) would make it exact.
- The first request after a quiet period can take a few seconds while the function and the
  serverless database wake up.
- Logs are under the project's **Logs** tab in Vercel; each line still has the `reqId`.

## Option B: AWS EC2 + Docker Compose + Nginx + HTTPS

Target: one small Ubuntu server running the whole stack, deployed automatically by GitHub Actions on
every push to `main`. It shows the Linux/server side, and costs a small monthly fee after AWS's new-account credits.

```
Internet ──443──> host Nginx (Let's Encrypt TLS) ──> 127.0.0.1:8080  web container (Nginx: SPA + /api proxy)
                                                                         └──> api container :3000 ──> db container :3306 (not exposed)
```

### 1. Create the server

1. AWS Console → EC2 → Launch instance: **Ubuntu 24.04 LTS**, `t3.micro` (or `t4g.small`), 20 GB gp3.
2. Key pair: create one, download the `.pem`.
3. Security group inbound: `22` (your IP only), `80`, `443` (anywhere).
4. Allocate an **Elastic IP** and associate it so the address survives restarts.
5. Point a domain (or a free subdomain, e.g. from DuckDNS) A-record → the Elastic IP.

### 2. Prepare Ubuntu

```bash
ssh -i jobtrail.pem ubuntu@<elastic-ip>

sudo apt update && sudo apt -y upgrade
# Docker Engine + Compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker
# Host Nginx + Certbot + basic firewall
sudo apt -y install nginx certbot python3-certbot-nginx ufw
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw --force enable
# 1 GB swap so builds don't run out of memory on a micro instance
sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 3. Get the code and secrets on the server

```bash
git clone https://github.com/czhi-heng/jobtrail.git ~/jobtrail && cd ~/jobtrail
cat > .env <<EOF
APP_DOMAIN=jobtrail.example.com
DB_ROOT_PASSWORD=$(openssl rand -hex 16)
DB_PASSWORD=$(openssl rand -hex 16)
JWT_ACCESS_SECRET=$(openssl rand -hex 48)
EOF
chmod 600 .env
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose exec api node dist/db/seed.js     # demo account
curl localhost:8080/api/health
```

### 4. HTTPS with host Nginx

`/etc/nginx/sites-available/jobtrail`:

```nginx
server {
  server_name jobtrail.example.com;
  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/jobtrail /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d jobtrail.example.com --redirect -m you@example.com --agree-tos -n
```

Certbot installs a renewal timer automatically (`systemctl list-timers | grep certbot`).

### 5. Continuous deployment

In GitHub → Settings → Secrets and variables → Actions:

| Type | Name | Value |
| --- | --- | --- |
| Secret | `EC2_HOST` | Elastic IP or domain |
| Secret | `EC2_USER` | `ubuntu` |
| Secret | `EC2_SSH_KEY` | contents of a **deploy-only** private key (add its public key to `~/.ssh/authorized_keys`) |
| Variable | `APP_DOMAIN` | `jobtrail.example.com` |
| Variable | `DEPLOY_ENABLED` | `true` |

Now every push to `main` runs CI → builds images → SSHes in → `git pull` → `docker compose up -d --build`
→ smoke-tests `/api/health`.

### 6. Operations

The scripts in [`ops/`](../ops) wrap the routine jobs. Install the schedule with `crontab -e`:

```cron
# Nightly demo reset: visitors can edit the demo account all day
0 3 * * *  ~/jobtrail/ops/reset-demo.sh >> ~/seed.log 2>&1
# Daily backup, keeps 7 days locally (set S3_URI=s3://bucket/jobtrail for an off-site copy)
30 3 * * * ~/jobtrail/ops/backup.sh >> ~/backup.log 2>&1
```

`backup.sh` dumps with `--single-transaction` (a consistent snapshot without locking the app),
writes to a `.partial` file first and only keeps it if the dump finished, so a failed night
never leaves an empty archive that looks like a good backup. Check `~/backup.log` now and then.

#### Restore

```bash
ls -lt ~/backups | head                                   # pick a backup
ops/restore.sh ~/backups/jobtrail-2026-12-01_0330.sql.gz  # asks before overwriting
docker compose restart api                                # drop pooled connections
curl -s https://$APP_DOMAIN/api/health
```

Practise a restore once after setting this up: a backup you have never restored is a guess.

#### Logs / status

```bash
docker compose ps
docker compose logs -f api            # JSON lines; find one request with: | grep '"reqId":"<id>"'
```

## Alternatives

- **Azure:** same steps on an Ubuntu VM (B1s); or Azure Container Apps + Azure Database for MariaDB/MySQL.
- **Without Docker:** Node 22 via nvm, PM2 (`pm2 start dist/server.js -i max`, `pm2 startup`), MariaDB from apt,
  host Nginx serving `frontend/dist/frontend/browser` and proxying `/api`.
