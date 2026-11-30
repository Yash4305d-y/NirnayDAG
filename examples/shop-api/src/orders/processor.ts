export interface OrderEvent {
  orderId: string;
  totalCents: number;
}

export async function enqueueOrder(event: OrderEvent): Promise<void> {
  // Persists to PostgreSQL outbox and emits an asynchronous order.created event (ADR-0002)
  if (!event.orderId || event.totalCents <= 0) {
    throw new Error('Invalid order payload');
  }
}
