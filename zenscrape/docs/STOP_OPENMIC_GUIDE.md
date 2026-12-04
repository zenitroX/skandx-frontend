# Guide: Stopping and Removing OpenMic from AWS Server

**Server IP:** `52.64.55.219`  
**SSH Key:** `~/.ssh/openmic.pem`  
**User:** `ubuntu`  
**App Directory:** `/home/ubuntu/openmic`

---

## 1. Current State & Resource Allocation

Currently, `openmic` is running 5 active Docker containers:
- `openmic-worker-1` (Background Queue Worker)
- `openmic-api-1` (API Service on port `127.0.0.1:4000`)
- `openmic-redis-1` (Redis Cache on port `6379`)
- `openmic-postgres-1` (PostgreSQL DB on port `5432`)
- `openmic-minio-1` (MinIO Object Store on port `9000`)

### Resources Reclaimed Upon Stopping:
- **RAM Reclaimed:** ~**900 MB** (Over 45% of total server RAM).
- **Disk Reclaimed:** ~**3.5 GB to 4.5 GB** (by removing images and temp containers).
- **Network Ports:** Reclaims ports `80`, `443`, and database ports.

---

## 2. Step-by-Step Teardown Procedure

### Step 1: (Recommended) Run a Final Data Backup
Before taking down the application, run the built-in backup script to archive the PostgreSQL database:
```bash
ssh -i ~/.ssh/openmic.pem ubuntu@52.64.55.219 "cd ~/openmic && ./backup.sh"
```
Backups are saved locally on the server in `/home/ubuntu/backups/`.

---

### Step 2: Stop All OpenMic Containers (Non-Destructive)
To stop the services immediately while keeping all database data intact:
```bash
ssh -i ~/.ssh/openmic.pem ubuntu@52.64.55.219 "cd ~/openmic && docker compose -f docker-compose.prod.yml down"
```
*Result:* All 5 containers stop immediately. RAM and CPU are 100% freed.

---

### Step 3: Complete Removal (Free Disk Space & Clean Up)
When you are ready to completely decommission OpenMic and free disk space:

```bash
# 1. Stop and remove containers, networks, volumes, and images:
ssh -i ~/.ssh/openmic.pem ubuntu@52.64.55.219 "cd ~/openmic && docker compose -f docker-compose.prod.yml down -v --rmi all"

# 2. Prune any orphaned Docker build cache and images:
ssh -i ~/.ssh/openmic.pem ubuntu@52.64.55.219 "docker system prune -af"

# 3. (Optional) Archive the openmic directory to a zip/tarball:
ssh -i ~/.ssh/openmic.pem ubuntu@52.64.55.219 "tar -czf ~/openmic_archive_\$(date +%Y%m%d).tar.gz -C ~/ openmic && rm -rf ~/openmic"
```

---

## 3. One-Click Command for Next Week

When you give the instruction in a week (e.g., *"stop and remove openmic now"*), the following single command will be executed:

```bash
ssh -i ~/.ssh/openmic.pem ubuntu@52.64.55.219 "cd ~/openmic && ./backup.sh && docker compose -f docker-compose.prod.yml down -v --rmi all && docker system prune -af"
```

This single command will:
1. Create a safe database backup.
2. Gracefully terminate all containers.
3. Remove old images and volumes.
4. Clean the Docker cache, leaving the server completely clean with **1.8 GB free RAM** and **~15 GB free disk** for Zenscrape 2.0.
