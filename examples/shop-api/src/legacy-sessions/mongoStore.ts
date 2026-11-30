export interface LegacyMongoSession {
  _id: string;
  userId: string;
}

export function readLegacySession(doc: LegacyMongoSession): string {
  // Deprecated MongoDB session reader pending removal (ADR-0005)
  return doc.userId;
}
