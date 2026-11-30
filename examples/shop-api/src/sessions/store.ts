export interface SessionRecord {
  sessionId: string;
  userId: string;
  expiresAt: string;
}

export function buildSessionInsert(record: SessionRecord): string {
  // Consolidated PostgreSQL session storage (ADR-0006)
  return `INSERT INTO sessions (id, user_id, expires_at) VALUES ('${record.sessionId}', '${record.userId}', '${record.expiresAt}')`;
}
