---
id: ADR-0004
title: Cache the Product Catalog in Redis
status: accepted
date: 2026-01-25
depends_on:
  - ADR-0001
affects:
  - "src/catalog/**"
---

# Cache the Product Catalog in Redis

## Context and Problem Statement
Product catalog reads account for over 80% of API traffic and put unnecessary read load on PostgreSQL.

## Decision
Cache serialized product catalog entries in Redis with a short TTL, falling back to PostgreSQL on cache misses.

## Consequences
- Reduces read latency and protects primary database capacity.
- Catalog updates must invalidate or refresh cached entries.
