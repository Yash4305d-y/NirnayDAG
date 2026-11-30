---
id: ADR-0003
title: Retry Failed Payments with Exponential Backoff
status: accepted
date: 2026-01-20
depends_on:
  - ADR-0002
affects:
  - "src/payments/**"
---

# Retry Failed Payments with Exponential Backoff

## Context and Problem Statement
Transient payment gateway errors occur during peak traffic and cause unnecessary order failures.

## Decision
Retry failed payment events emitted by the order pipeline using exponential backoff with jitter up to 5 attempts.

## Consequences
- Improves payment completion rate without overwhelming the gateway.
- Payment handlers must remain idempotent across retries.
