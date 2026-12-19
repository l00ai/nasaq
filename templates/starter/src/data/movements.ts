import { createMemoryServer, createRemoteSource, withDelay } from '@nasaq/core';
import { customers, orders } from './sample';
import { say } from './say';

export interface Movement {
  id: number;
  date: string;
  warehouse: string;
  product: string;
  category: string;
  customer: string | null;
  quantity: number;
  total: number;
}

/*
 * A list too long to send to the browser. The server computes filters, groups and totals,
 * and the grid fetches the rows that come into view.
 *
 * For a real one, answer the requests with `@nasaq/server` and send them with
 * `httpSender({ url })`; nothing else on the page changes.
 */
function createServer() {
  const warehouses = [
    say('المستودع الرئيسي', 'Main warehouse'),
    say('فرع الشمال', 'North branch'),
    say('فرع الجنوب', 'South branch'),
  ];
  const rows: Movement[] = Array.from({ length: 100_000 }, (_, index) => {
    const order = orders[(index * 7919) % orders.length] as (typeof orders)[number];
    const isSale = index % 4 !== 0;
    return {
      id: index + 1,
      date: order.date,
      warehouse: warehouses[(index * 31) % 3] as string,
      product: order.product,
      category: order.category,
      customer: isSale ? (customers[index % customers.length]?.name ?? null) : null,
      quantity: isSale ? -order.quantity : order.quantity * 3,
      total: order.total,
    };
  });
  return createMemoryServer(rows, {
    id: 'number',
    date: 'date',
    warehouse: 'string',
    product: 'string',
    category: 'string',
    customer: 'string',
    quantity: 'number',
    total: 'number',
  });
}

let server: ReturnType<typeof createServer> | null = null;

export const movementSource = createRemoteSource<Movement>({
  key: 'id',
  send: withDelay((request) => {
    server ??= createServer();
    return server(request);
  }, 120),
});
