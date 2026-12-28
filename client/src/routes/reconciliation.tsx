import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Upload } from 'lucide-react';
import type { ReconciliationIssue, ReconciliationIssueKind, ReconciliationReport, StatementIssueResponse, StatementReconciliationReport } from 'shared';
import { Choices, ReportSection } from '@/components/dashboard/ReportSection';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneHeader } from '@/components/layout/phone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { useListParams } from '@/hooks/useListParams';
import { useImportStatement, useReconciliationReport } from '@/hooks/useReconciliation';
import { formatDate, formatMoney, formatNumber, nairobiDay } from '@/lib/format';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/reconciliation')({
  component: ReconciliationPage,
});

const plural = (value: number, word: string) => `${formatNumber(value)} ${word}${value === 1 ? '' : 's'}`;
const orderName = (order: { order_id: string; order_number: string | null }) => order.order_number ?? `#${order.order_id}`;

/** Most pressing first: money owed or lost, then money to check. */
const ISSUES: { kind: ReconciliationIssueKind; label: string; urgent?: boolean }[] = [
  { kind: 'refund_owed', label: 'Refund owed', urgent: true },
  { kind: 'payment_reversed', label: 'Payment taken back', urgent: true },
  { kind: 'completed_payment_without_capture', label: 'Paid, but missing from your records', urgent: true },
  { kind: 'held_for_review', label: 'Held for review' },
  { kind: 'amount_mismatch', label: 'Amount differs' },
  { kind: 'paid_without_capture', label: 'No payment record' },
  { kind: 'marked_paid_manually', label: 'Marked paid by hand' },
];

const STATEMENT_ISSUE_LABELS: Record<StatementIssueResponse['kind'], string> = {
  not_in_ledger: 'Not in your records',
  amount_mismatch: 'Amount differs',
  unknown_reference: 'Unknown reference',
  not_successful: 'Not completed',
  reversed: 'Reversed',
  unreadable_amount: 'Unreadable amount',
};

const COLUMN_LABELS: Record<string, string> = {
  tracking: 'Tracking ID',
  merchantReference: 'Merchant reference',
  confirmationCode: 'Confirmation code',
  amount: 'Amount',
  fee: 'Fee',
  date: 'Date',
  status: 'Status',
};

// The Nairobi day, so the range is right just after midnight too.
const daysAgo = (days: number) => nairobiDay(new Date(Date.now() - days * 86_400_000));

function ReconciliationPage() {
  // The date range lives in the URL (last 30 days by default).
  const today = daysAgo(0);
  const list = useListParams({ from: daysAgo(29), to: today });
  const from = String(list.params.from);
  const to = String(list.params.to);
  const preset = to === today ? [7, 30].find((days) => from === daysAgo(days - 1)) : undefined;
  const [choosing, setChoosing] = useState(false);
  const period = choosing || !preset ? 'dates' : String(preset);
  const { data: report, isLoading, error } = useReconciliationReport(from, to);

  return (
    <DashboardLayout>
      <PhoneHeader title="Reconciliation" />
      <div className="flex flex-col gap-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-md:hidden">
            <h1 className="text-2xl font-semibold leading-tight">Reconciliation</h1>
            <p className="mt-1 text-sm text-muted-foreground">Check that orders, Paystack and your payment records agree.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3 max-md:w-full">
            {period === 'dates' && (
              <div className="grid grid-cols-2 gap-2 max-md:order-last max-md:w-full">
                <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">
                  From
                  <Input type="date" value={from} max={to} onChange={(e) => list.update({ from: e.target.value })} />
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">
                  To
                  <Input type="date" value={to} min={from} max={today} onChange={(e) => list.update({ to: e.target.value })} />
                </label>
              </div>
            )}
            <Choices label="Period" value={period}
              options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: 'dates', label: 'Dates' }]}
              onChange={(value) => {
                setChoosing(value === 'dates');
                if (value !== 'dates') list.update({ from: daysAgo(Number(value) - 1), to: today });
              }} />
          </div>
        </div>

        {/* Phones: money, problems, statement. Wider screens: problems on the left, the rest beside them. */}
        <div className="grid grid-cols-[minmax(0,1fr)] md:gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start">
          {report ? (
            <>
              <Money report={report} />
              <Issues report={report} />
            </>
          ) : isLoading ? (
            <div role="status" aria-label="Loading" className="mb-6 flex flex-col gap-3 md:mb-0">
              <div className="skeleton h-9 w-1/2" />
              <div className="skeleton h-40 rounded-2xl!" />
              <div className="skeleton h-40 rounded-2xl!" />
            </div>
          ) : (
            <ErrorNotice className="self-start max-md:mb-6">{errorMessage(error, 'The report couldn’t be loaded. Check your connection, then change the dates or refresh the page.')}</ErrorNotice>
          )}
          <StatementImport />
        </div>
      </div>
    </DashboardLayout>
  );
}

/** What came in, what went out again, and what is left. */
function Money({ report: { from, to, totals } }: { report: ReconciliationReport }) {
  const out: [string, number][] = [['Refunded', totals.refunded], ['Taken back by Paystack', totals.reversed], ['Paystack fees', totals.fees]];
  return (
    <ReportSection title="Money kept" detail={from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`} className="lg:col-start-2 lg:row-start-1">
      <p className="text-3xl font-semibold leading-tight tracking-tight tabular-nums">{formatMoney(totals.net_after_fees)}</p>
      <dl className="mt-4 text-[14px]">
        <div className="flex justify-between gap-3 border-t py-2.5">
          <dt>Received<span className="text-muted-foreground"> from {plural(totals.paid_orders, 'order')}</span></dt>
          <dd className="shrink-0 font-medium tabular-nums">{formatMoney(totals.captured)}</dd>
        </div>
        {out.map(([label, value]) => (
          <div key={label} className={cn('flex justify-between gap-3 border-t py-2.5', value === 0 && 'text-muted-foreground')}>
            <dt>{label}</dt>
            <dd className={cn('shrink-0 tabular-nums', value > 0 && 'font-medium')}>{value > 0 ? `− ${formatMoney(value)}` : 'None'}</dd>
          </div>
        ))}
      </dl>
      {totals.fees === 0 && totals.captured > 0 && (
        <p className="text-sm text-muted-foreground">Paystack’s fees are counted once you upload its statement.</p>
      )}
    </ReportSection>
  );
}

/** Orders whose payment doesn't add up, one group per kind of problem. */
function Issues({ report }: { report: ReconciliationReport }) {
  const count = report.issues.length;
  const groups = ISSUES.map((group) => ({ ...group, issues: report.issues.filter((issue) => issue.kind === group.kind) })).filter((group) => group.issues.length > 0);
  return (
    <ReportSection className="lg:col-start-1 lg:row-span-2 lg:row-start-1" title={
      <span className="flex items-center gap-2" role="status">
        {count === 0
          ? <CheckCircle2 className="size-5 shrink-0 text-[var(--color-success-text)]" aria-hidden="true" />
          : <AlertTriangle className="size-5 shrink-0 text-[var(--color-warning-text)]" aria-hidden="true" />}
        {count === 0 ? 'Everything adds up' : `${plural(count, 'thing')} to look at`}
      </span>
    }>
      {count === 0
        ? <p className="text-sm text-muted-foreground">Every order with a payment in this period matches its Paystack payment and your records.</p>
        : <div className="space-y-6">{groups.map((group) => <IssueGroup key={group.kind} {...group} />)}</div>}
    </ReportSection>
  );
}

const SHOWN = 4;

function IssueGroup({ label, urgent, issues }: { label: string; urgent?: boolean; issues: ReconciliationIssue[] }) {
  const [all, setAll] = useState(false);
  // Some problems read the same for every order: say it once.
  const shared = issues.every((issue) => issue.message === issues[0].message) ? issues[0].message : null;
  return (
    <section aria-label={label}>
      <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-semibold">
        <span className={urgent ? 'text-[var(--color-danger-text)]' : undefined}>{label}</span>
        <span className="text-sm font-medium tabular-nums text-muted-foreground">{formatNumber(issues.length)}</span>
      </h3>
      {shared && <p className="mt-0.5 text-sm text-muted-foreground">{shared}</p>}
      <ul className="mt-2 divide-y border-t">
        {(all ? issues : issues.slice(0, SHOWN)).map((issue) => (
          <OrderRow key={issue.order_id} order={issue} amount={issue.amount ?? issue.expected}>{!shared && issue.message}</OrderRow>
        ))}
      </ul>
      {issues.length > SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-11 text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring">
          {all ? 'Show fewer' : `Show all ${formatNumber(issues.length)}`}
        </button>
      )}
    </section>
  );
}

/** Opens the order it is about. */
function OrderRow({ order, amount, children }: { order: { order_id: string; order_number: string | null }; amount: number | null; children?: ReactNode }) {
  return (
    <li>
      <Link to="/orders" search={{ order_id: order.order_id }} className="nav-link flex min-h-12 items-center gap-2 py-2.5 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring">
        <span className="min-w-0 flex-1">
          <span className="flex justify-between gap-3 text-[14px] font-medium">
            <span className="truncate">{orderName(order)}</span>
            {amount != null && <span className="shrink-0 tabular-nums">{formatMoney(amount)}</span>}
          </span>
          {children && <span className="mt-0.5 block break-words text-sm text-muted-foreground">{children}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** The line that opens a <details className="group">. */
function Summary({ children }: { children: ReactNode }) {
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring md:min-h-0 [&::-webkit-details-marker]:hidden">
      <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
      {children}
    </summary>
  );
}

/** Checks Paystack's own export against the shop's records. Nothing is saved until the fees are recorded. */
function StatementImport() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<StatementReconciliationReport | null>(null);
  const [failed, setFailed] = useState('');
  const importStatement = useImportStatement();
  const recording = importStatement.isPending && importStatement.variables?.recordFees;

  const run = async (statement: File, recordFees: boolean) => {
    setFailed('');
    try {
      setResult((await importStatement.mutateAsync({ file: statement, recordFees })).data ?? null);
    } catch (err) {
      // A preview that is already on screen stays, so recording can be tried again.
      setFailed(errorMessage(err, recordFees
        ? 'The fees couldn’t be recorded. Check your connection, then try again.'
        : 'The statement couldn’t be read. Check it’s the transactions CSV export from Paystack and try again.'));
    }
  };

  return (
    <ReportSection title="Paystack statement" detail="Check Paystack’s own list against your orders, and record its fees." className="lg:col-start-2">
      <div className="space-y-4">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="Paystack statement file"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            // So the same file can be chosen again after a fix.
            e.target.value = '';
            if (!chosen) return;
            setFile(chosen);
            setResult(null);
            void run(chosen, false);
          }}
        />
        <Button variant="outline" className="max-md:w-full" onClick={() => fileRef.current?.click()} disabled={importStatement.isPending}>
          <Upload className="size-4" />
          {importStatement.isPending && !recording ? 'Checking…' : file ? 'Choose another file' : 'Choose CSV file'}
        </Button>
        {file && <p className="truncate text-sm text-muted-foreground">{file.name}</p>}
        <ErrorNotice>{failed}</ErrorNotice>

        {result ? (
          <StatementResult result={result} action={!result.recorded && result.fees_found > 0 && file && (
            <Button className="w-full" onClick={() => run(file, true)} disabled={importStatement.isPending}>
              {recording ? 'Recording…' : `Record ${plural(result.fees_found, 'fee')}, ${formatMoney(result.fees_total)}`}
            </Button>
          )} />
        ) : (
          <details className="group text-sm text-muted-foreground">
            <Summary>How to get the file</Summary>
            <ol className="list-decimal space-y-1 pl-5 pt-1">
              <li>In Paystack, open Transactions and pick the dates.</li>
              <li>Choose Export CSV. Keep the Reference, Amount, Fees, Status and Paid At columns.</li>
              <li>Choose that file here. You see the result first; fees are only saved when you record them.</li>
            </ol>
            <p className="pt-2">Uploading the same statement twice is safe.</p>
          </details>
        )}
      </div>
    </ReportSection>
  );
}

function StatementResult({ result, action }: { result: StatementReconciliationReport; action: ReactNode }) {
  const clean = result.issues.length === 0 && result.missing_from_statement.length === 0;
  const Icon = clean ? CheckCircle2 : AlertTriangle;
  const already = result.fees_found - result.fees_recorded;
  return (
    <div className="space-y-5">
      <div role="status">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <Icon className={cn('size-5 shrink-0', clean ? 'text-[var(--color-success-text)]' : 'text-[var(--color-warning-text)]')} aria-hidden="true" />
          {formatNumber(result.matched)} of {plural(result.rows, 'payment')} matched
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.date_range ? `${formatDate(result.date_range.from)} to ${formatDate(result.date_range.to)}` : 'The dates couldn’t be read, so payments missing from the statement weren’t checked.'}
        </p>
        {result.recorded && (
          <p className="mt-2 text-sm font-medium text-[var(--color-success-text)]">
            {plural(result.fees_recorded, 'new fee')} recorded{already > 0 && `, ${formatNumber(already)} already recorded before`}.
          </p>
        )}
      </div>
      {action}

      {result.issues.length > 0 && (
        <section>
          <h3 className="flex justify-between gap-3 text-[15px] font-semibold">On the statement, to check<span className="text-sm font-medium tabular-nums text-muted-foreground">{formatNumber(result.issues.length)}</span></h3>
          <ul className="mt-2 divide-y border-t">
            {result.issues.map((issue) => {
              const text = <>{STATEMENT_ISSUE_LABELS[issue.kind]}. {issue.message}<span className="block">Row {issue.row}{issue.reference && `, ${issue.reference}`}</span></>;
              return issue.order_id
                ? <OrderRow key={`${issue.row}-${issue.kind}`} order={{ order_id: issue.order_id, order_number: issue.order_number }} amount={issue.statement_amount}>{text}</OrderRow>
                : (
                  <li key={`${issue.row}-${issue.kind}`} className="py-2.5">
                    <p className="flex justify-between gap-3 text-[14px] font-medium">
                      <span>No matching order</span>
                      {issue.statement_amount != null && <span className="shrink-0 tabular-nums">{formatMoney(issue.statement_amount)}</span>}
                    </p>
                    <p className="mt-0.5 break-words text-sm text-muted-foreground">{text}</p>
                  </li>
                );
            })}
          </ul>
        </section>
      )}

      {result.missing_from_statement.length > 0 && (
        <section>
          <h3 className="flex justify-between gap-3 text-[15px] font-semibold">Missing from the statement<span className="text-sm font-medium tabular-nums text-muted-foreground">{formatNumber(result.missing_from_statement.length)}</span></h3>
          <p className="mt-0.5 text-sm text-muted-foreground">You have a record of these payments, but Paystack doesn’t list them.</p>
          <ul className="mt-2 divide-y border-t">
            {result.missing_from_statement.map((payment, i) => (
              <OrderRow key={`${payment.reference}-${i}`} order={payment} amount={payment.amount}>{payment.reference}</OrderRow>
            ))}
          </ul>
        </section>
      )}

      <details className="group text-sm text-muted-foreground">
        <Summary>Columns read from your file</Summary>
        <ul className="grid gap-1 pt-1">
          {Object.entries(result.columns).map(([key, column]) => <li key={key}>{COLUMN_LABELS[key] ?? key}: {column ?? 'not found'}</li>)}
        </ul>
      </details>
    </div>
  );
}
