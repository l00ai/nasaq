import { createArraySource } from '@nasaq/core';
import { say } from './say';

/** Sample data. Replace these sources with `createRestSource({ url, key })` for a real API. */

export interface Customer {
  id: number;
  name: string;
  city: string;
  segment: string;
  email: string;
  phone: string;
  creditLimit: number;
  active: boolean;
  since: string;
}

export interface Order {
  id: number;
  date: string;
  customer: string;
  city: string;
  product: string;
  category: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  status: string;
  paid: boolean;
}

/** A small seeded generator, so the sample looks the same on every load. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const random = createRandom(7);
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

export const cities = [
  say('عمّان', 'Amman'),
  say('إربد', 'Irbid'),
  say('الزرقاء', 'Zarqa'),
  say('العقبة', 'Aqaba'),
  say('السلط', 'Salt'),
  say('مادبا', 'Madaba'),
  say('الكرك', 'Karak'),
];
export const segments = [
  { value: 'retail', label: say('تجزئة', 'Retail') },
  { value: 'wholesale', label: say('جملة', 'Wholesale') },
  { value: 'government', label: say('حكومي', 'Government') },
];
export const statuses = [
  { value: 'draft', label: say('مسودة', 'Draft') },
  { value: 'confirmed', label: say('مؤكد', 'Confirmed') },
  { value: 'shipped', label: say('تم الشحن', 'Shipped') },
  { value: 'delivered', label: say('تم التسليم', 'Delivered') },
  { value: 'cancelled', label: say('ملغى', 'Cancelled') },
];

const companies = [
  say('شركة النور للتجارة', 'Bright Trading'),
  say('مؤسسة الأفق', 'Horizon Est.'),
  say('الشرق للتوريدات', 'Eastern Supplies'),
  say('مجموعة الريان', 'Rayyan Group'),
  say('دار المعرفة', 'House of Knowledge'),
  say('البتراء للأجهزة', 'Petra Appliances'),
  say('الواحة للأغذية', 'Oasis Foods'),
  say('شركة السنابل', 'Sanabel Co.'),
  say('مؤسسة الياسمين', 'Jasmine Est.'),
  say('الجسر للمقاولات', 'Bridge Contracting'),
  say('أسواق المدينة', 'City Markets'),
  say('الرواد للتقنية', 'Pioneer Tech'),
];
const products: [string, string, number][] = [
  [say('حاسوب محمول 14 بوصة', '14-inch laptop'), say('حواسيب', 'Computers'), 720],
  [say('شاشة 27 بوصة', '27-inch monitor'), say('حواسيب', 'Computers'), 245],
  [say('لوحة مفاتيح لاسلكية', 'Wireless keyboard'), say('ملحقات', 'Accessories'), 38],
  [say('فأرة مكتبية', 'Desktop mouse'), say('ملحقات', 'Accessories'), 17.5],
  [say('طابعة ليزر', 'Laser printer'), say('طابعات', 'Printers'), 189],
  [say('حبر طابعة أسود', 'Black toner'), say('طابعات', 'Printers'), 52],
  [say('كرسي مكتب', 'Office chair'), say('أثاث', 'Furniture'), 135],
  [say('مكتب خشبي 140 سم', 'Wooden desk, 140 cm'), say('أثاث', 'Furniture'), 260],
  [say('جهاز توجيه شبكة', 'Network router'), say('شبكات', 'Networking'), 96],
  [say('محوّل شبكة 24 منفذًا', '24-port switch'), say('شبكات', 'Networking'), 310],
];

const isoDay = (offset: number) => {
  const date = new Date(2026, 11, 18 - offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const customers: Customer[] = companies.map((name, index) => ({
  id: index + 1,
  name,
  city: pick(cities),
  segment: pick(segments).value,
  email: `info${index + 1}@example.com`,
  phone: `06 555 ${String(1000 + index * 37)}`,
  creditLimit: 1000 + Math.floor(random() * 40) * 250,
  active: random() > 0.2,
  since: isoDay(200 + Math.floor(random() * 1800)),
}));

export const orders: Order[] = Array.from({ length: 5000 }, (_, index) => {
  const customer = pick(customers);
  const [product, category, unitPrice] = pick(products);
  const quantity = 1 + Math.floor(random() * 40);
  const discount = pick([0, 0, 0, 0.05, 0.1, 0.15]);
  const status = pick(statuses).value;
  return {
    id: 10248 + index,
    date: isoDay(Math.floor(random() * 365)),
    customer: customer.name,
    city: customer.city,
    product,
    category,
    quantity,
    unitPrice,
    discount,
    total: Math.round(quantity * unitPrice * (1 - discount) * 100) / 100,
    status,
    paid: status === 'delivered' || random() > 0.6,
  };
});

let nextOrder = 10248 + orders.length;
export const orderSource = createArraySource(orders, {
  key: 'id',
  createRow: (values) => {
    const quantity = values.quantity ?? 1;
    const unitPrice = values.unitPrice ?? 0;
    const discount = values.discount ?? 0;
    return {
      ...values,
      id: nextOrder++,
      total: Math.round(quantity * unitPrice * (1 - discount) * 100) / 100,
    } as Order;
  },
});

let nextCustomer = customers.length + 1;
export const customerSource = createArraySource(customers, {
  key: 'id',
  createRow: (values) => ({ ...values, id: nextCustomer++ }) as Customer,
});
