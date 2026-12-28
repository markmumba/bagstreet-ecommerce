import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/api';

export interface DashboardOrderItem {
  id: string;
  order_number?: string;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  status: string;
  payment_status: string;
  total_amount: number;
  item_count: number;
  unit_count: number;
  created_at: string;
  paid_at?: string;
}

export interface DashboardStockRisk {
  variant_id: string;
  product_id: string;
  product_name: string;
  image_url?: string;
  sku: string;
  size?: string;
  color?: string;
  stock: number;
  low_stock_threshold: number;
  severity: 'out' | 'low';
}

export interface DashboardTopProduct {
  product_id: string;
  product_name: string;
  image_url?: string;
  units_sold: number;
  revenue: number;
}

export interface DashboardOverview {
  generated_at: string;
  summary: {
    paid_revenue_today: number;
    paid_revenue_7d: number;
    /** The 7 days before those. */
    paid_revenue_prev_7d: number;
    paid_revenue_30d: number;
    paid_revenue_prev_30d: number;
    paid_orders_today: number;
    orders_to_fulfill: number;
    /** Without the ones already out for delivery. */
    orders_to_send: number;
    unpaid_pending_orders: number;
    failed_payment_orders: number;
    low_stock_variants: number;
    out_of_stock_variants: number;
    active_products: number;
    out_of_stock_products: number;
    low_stock_products: number;
  };
  revenue_trend: { date: string; revenue: number; orders: number }[];
  status_counts: { status: string; count: number }[];
  fulfillment_queue: DashboardOrderItem[];
  send_next: DashboardOrderItem[];
  payment_issues: DashboardOrderItem[];
  stock_risks: DashboardStockRisk[];
  top_products: DashboardTopProduct[];
  launch_metrics: LaunchMetrics;
}

export interface LaunchMetrics {
  payment_success: { placed: number; paid: number; rate: number | null; window_days: number; target: number };
  checkout_completion: { started: number; placed: number; rate: number | null; window_days: number; target: number };
  dispatch_minutes: { median: number | null; dispatched: number; window_days: number; target: number };
}

export const dashboardKeys = { all: ['dashboard'] as const, overview: ['dashboard', 'overview'] as const };

/** Sales, work waiting and stock, refreshed every minute while a page shows them. */
export function useDashboardOverview() {
  return useQuery({
    queryKey: dashboardKeys.overview,
    queryFn: () => apiClient.get<DashboardOverview>('/api/dashboard/overview'),
    refetchInterval: 60_000,
  });
}
