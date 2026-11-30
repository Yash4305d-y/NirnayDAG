---
id: ADR-0001
title: Use PostgreSQL as the Primary Database
status: accepted
date: 2026-01-10
tags:
  - database
---

# Use PostgreSQL as the Primary Database

## Context and Problem Statement
Shop API needs a reliable transactional datastore for orders, customer sessions, and core catalog metadata.

## Decision
Use PostgreSQL as the primary relational database for all transactional workloads.

## Consequences
- Strong ACID guarantees for order placement and session state.
- Downstream services and caching layers depend on PostgreSQL as the source of truth.
