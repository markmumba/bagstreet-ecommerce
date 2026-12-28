import { createFileRoute } from '@tanstack/react-router';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneHeader } from '@/components/layout/phone';
import { OrderStatusChart } from '@/components/dashboard/OrderStatusChart';
import { LaunchMetricsCard, RecommendationsCard, TopProductsCard } from '@/components/dashboard/ReportCards';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { useDashboardOverview } from '@/hooks/useDashboard';

export const Route = createFileRoute('/reports')({ component: ReportsPage });

/** Phones: the figures to look at now and then. Wider screens have them on the dashboard. */
function ReportsPage() {
  const { data, error, isLoading } = useDashboardOverview();
  return (
    <DashboardLayout>
      <PhoneHeader title="Reports" back={{ to: '/dashboard', title: 'Home' }} />
      <div className="mx-auto flex max-w-3xl flex-col p-4 md:gap-4">
        <h1 className="text-2xl font-semibold max-md:sr-only">Reports</h1>
        {data ? (
          <>
            <RevenueChart overview={data} />
            <TopProductsCard products={data.top_products} />
            <OrderStatusChart data={data.status_counts} />
            <LaunchMetricsCard metrics={data.launch_metrics} />
            <RecommendationsCard />
          </>
        ) : isLoading ? (
          <div role="status" aria-label="Loading" className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-52 rounded-2xl!" />)}
          </div>
        ) : (
          <ErrorNotice>{errorMessage(error, 'The reports couldn’t be loaded. Check your connection, then try again.')}</ErrorNotice>
        )}
      </div>
    </DashboardLayout>
  );
}
