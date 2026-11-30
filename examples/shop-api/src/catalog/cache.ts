export interface CatalogItem {
  sku: string;
  priceCents: number;
}

export function getCatalogCacheKey(sku: string): string {
  // Redis cache key backed by PostgreSQL source of truth (ADR-0004)
  return `catalog:v1:${sku}`;
}
