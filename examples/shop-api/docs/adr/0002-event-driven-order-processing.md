---
id: ADR-0002
title: Event-Driven Order Processing
status: accepted
date: 2026-01-15
depends_on:
  - ADR-0001
affects:
  - "src/orders/**"
---

# Event-Driven Order Processing

## Context and Problem Statement
Checkout requests should not block on downstream fulfillment and payment workflows.

## Decision
Persist order state in PostgreSQL using the transactional outbox pattern and publish domain events asynchronously.

## Consequences
- Order handlers remain fast and decoupled from downstream consumers.
- Requires idempotent event consumers for payments and notifications.
