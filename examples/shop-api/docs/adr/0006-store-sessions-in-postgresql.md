---
id: ADR-0006
title: Store Sessions in PostgreSQL
status: accepted
date: 2026-02-01
depends_on:
  - ADR-0001
supersedes:
  - ADR-0005
affects:
  - "src/sessions/**"
---

# Store Sessions in PostgreSQL

## Context and Problem Statement
Operating a separate MongoDB cluster solely for user sessions added operational overhead and split transaction boundaries.

## Decision
Store user sessions in PostgreSQL alongside orders and catalog data, replacing the deprecated MongoDB session store.

## Consequences
- Eliminates an extra database dependency in production.
- Simplifies backup, failover, and local development.
