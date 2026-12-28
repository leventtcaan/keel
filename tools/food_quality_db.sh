#!/usr/bin/env bash
# The PostgreSQL the food measurement runs on (K-1581, .github/workflows/food-quality.yml), on a GitHub runner only.
#   food_quality_db.sh start            an empty one, the version and settings production has (deploy/compose.yaml)
#   food_quality_db.sh restore <file>   puts a dump back
#   food_quality_db.sh dump <file>      writes one
set -euo pipefail
name=food-db
case ${1:-} in
  start)
    image=$(sed -n 's/^postgres-image = "\(.*\)"$/\1/p' "$(dirname "$0")/../backend/gradle/libs.versions.toml")
    docker run -d --name "$name" -p 127.0.0.1:5432:5432 --shm-size 1g -e POSTGRES_DB=keel -e POSTGRES_USER=keel -e POSTGRES_PASSWORD="$KEEL_DB_PASSWORD" "postgres:$image" \
      postgres -c shared_buffers=1536MB -c effective_cache_size=5GB -c random_page_cost=1.1 -c work_mem=16MB \
      -c maintenance_work_mem=1GB -c synchronous_commit=off -c max_wal_size=8GB
    for _ in $(seq 60); do
      if docker exec "$name" pg_isready -q -h 127.0.0.1 -U keel -d keel; then exit 0; fi
      sleep 1
    done
    docker logs "$name" >&2
    exit 1
    ;;
  restore)
    docker cp "$2" "$name:/tmp/food.dump"
    docker exec "$name" pg_restore -U keel -d keel -j 4 --no-owner --exit-on-error /tmp/food.dump
    docker exec -u root "$name" rm /tmp/food.dump
    ;;
  dump)
    docker exec "$name" pg_dump -U keel -d keel -Fc -Z zstd:3 -f /tmp/food.dump
    docker cp "$name:/tmp/food.dump" "$2"
    docker exec "$name" rm /tmp/food.dump
    ls -la "$2"
    ;;
  *) sed -n '2,5p' "$0" >&2; exit 2 ;;
esac
