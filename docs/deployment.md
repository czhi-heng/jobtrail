# Deployment — AWS EC2 + Docker Compose + Nginx + HTTPS

Target: one small Ubuntu server running the whole stack, deployed automatically by GitHub Actions on
every push to `main`. Cheap (free tier eligible for 12 months), and shows Linux/server skills.

```
Internet ──443──> host Nginx (Let's Encrypt TLS) ──> 127.0.0.1:8080  web container (Nginx: SPA + /api proxy)
                                                                         └──> api container :3000 ──> db container :3306 (not exposed)
```

## 1. Create the server

1. AWS Console → EC2 → Launch instance: **Ubuntu 24.04 LTS**, `t3.micro` (or `t4g.small`), 20 GB gp3.
2. Key pair: create one, download the `.pem`.
3. Security group inbound: `22` (your IP only), `80`, `443` (anywhere).
4. Allocate an **Elastic IP** and associate it so the address survives restarts.
5. Point a domain (or a free subdomain, e.g. from DuckDNS) A-record → the Elastic IP.

## 2. Prepare Ubuntu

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

## 3. Get the code and secrets on the server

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

## 4. HTTPS with host Nginx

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

## 5. Continuous deployment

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

## 6. Operations

```bash
# Nightly demo reset (crontab -e)
0 3 * * * cd ~/jobtrail && docker compose exec -T api node dist/db/seed.js >> ~/seed.log 2>&1

# Daily backup, keep 7 days
30 3 * * * cd ~/jobtrail && docker compose exec -T db sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" jobtrail' | gzip > ~/backups/jobtrail-$(date +\%F).sql.gz && find ~/backups -mtime +7 -delete

# Restore
gunzip -c ~/backups/jobtrail-2026-12-01.sql.gz | docker compose exec -T db sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" jobtrail'

# Logs / status
docker compose ps
docker compose logs -f api
```

## Alternatives

- **Azure:** same steps on an Ubuntu VM (B1s); or Azure Container Apps + Azure Database for MariaDB/MySQL.
- **Without Docker:** Node 22 via nvm, PM2 (`pm2 start dist/server.js -i max`, `pm2 startup`), MariaDB from apt,
  host Nginx serving `frontend/dist/frontend/browser` and proxying `/api`.
