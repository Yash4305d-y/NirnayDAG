---
id: ADR-0005
title: Store Sessions in MongoDB
status: deprecated
date: 2026-01-05
superseded_by:
  - ADR-0006
affects:
  - "src/legacy-sessions/**"
---

# Store Sessions in MongoDB

## Context and Problem Statement
Early prototypes stored user sessions in a separate MongoDB cluster for flexible document schemas.

## Decision
Store user sessions in MongoDB. This decision is now deprecated in favor of consolidating session storage into PostgreSQL.

## Consequences
- Legacy session code remains in `src/legacy-sessions/**` until migration completes.
- New features must not read from or write to MongoDB sessions.
