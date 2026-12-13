---
"@getvision/server": patch
---

Event bus now connects to the Redis database named in `REDIS_URL` (e.g. `redis://host:6379/6`) instead of always using database 0. `pubsub.redis.db` is also supported and overrides the URL index. `pubsub.redis` keys set to `undefined` no longer erase the values parsed from `REDIS_URL`.
