// What the examples in docs/ take for granted: your own data and functions.
import type { DataSource } from '@nasaq/core';
import type { GridColumn } from '@nasaq/grid';
import type { ResourceDefinition } from '@nasaq/server';
import type { ReactElement } from 'react';

declare global {
  interface Order {
    id: number;
    date: string;
    customerId: number;
    customer: string;
    category: string;
    city: string;
    status: string;
    total: number;
  }
  interface Customer {
    id: number;
    name: string;
  }
  interface Invoice {
    id: string;
    number: string;
    customer: string;
    total: number;
    createdAt: string;
  }
  const initialOrders: Order[];
  const orders: DataSource<Order>;
  const customers: DataSource<Customer>;
  const orderColumns: GridColumn<Order>[];
  const customerColumns: GridColumn<Customer>[];
  const months: { month: string; sales: number; target: number }[];
  const openId: number;
  function openOrder(id: number): void;
  function setIds(ids: number[]): void;
  function addOrder(): void;
  function closeDocuments(ids: string[]): void;
  function getToken(): string;
  function requireUser(request: Request): Promise<{ branchId: string }>;
  function invoices(branchId: string): ResourceDefinition;
  function App(): ReactElement;
  function Menu(): ReactElement;
  const prisma: {
    $queryRawUnsafe(text: string, ...values: unknown[]): Promise<Record<string, unknown>[]>;
  };
  const api: {
    orders(query: object): Promise<{ rows: Order[]; count: number }>;
    updateOrder(id: string | number, changes: Partial<Order>): Promise<Order>;
    createProduct(values: object): Promise<{ nameTaken: boolean }>;
    archive(): Promise<void>;
  };
}
