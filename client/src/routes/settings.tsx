import { useId, useState, type ReactNode } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { ChevronRight, Truck } from 'lucide-react';
import { USER_ROLE } from 'shared';
import { ProductPhoto } from '@/components/dashboard/ReportCards';
import { ReportSection } from '@/components/dashboard/ReportSection';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { getInitials } from '@/components/layout/navigation';
import { PhoneHeader } from '@/components/layout/phone';
import { PushControl } from '@/components/notifications/PushControl';
import { HomepageDialog } from '@/components/settings/HomepageDialog';
import { Button } from '@/components/ui/button';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/context/AuthContext';
import { useFreeDeliveryThreshold } from '@/hooks/usePromotions';
import { usePushKey } from '@/hooks/usePush';
import { useOrderHandoverSettings, useStorefrontHeroSettings, useUpdateOrderHandoverSettings } from '@/hooks/useSettings';
import { useUsers } from '@/hooks/useUsers';
import { formatMoney } from '@/lib/format';
import { toast } from '@/lib/toast';
import { apiClient } from '@/services/api';

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
});

/** Admins only. Switches save as they are flipped; anything longer opens on its own page. */
function SettingsPage() {
  const { data: pushKey } = usePushKey();
  return (
    <DashboardLayout>
      <PhoneHeader title="Settings" />
      <div className="flex max-w-2xl flex-col p-4 sm:p-6 md:gap-4">
        <h1 className="mb-2 text-2xl font-semibold leading-tight max-md:hidden">Settings</h1>
        <ReportSection title="Alerts">
          <Rows>
            {pushKey && <li className="py-4"><PushControl /></li>}
            <ManagerAlerts />
          </Rows>
        </ReportSection>
        <ReportSection title="Shop">
          <Rows>
            <Homepage />
            <FreeDelivery />
          </Rows>
        </ReportSection>
        <ReportSection title="Your account">
          <Account />
        </ReportSection>
      </div>
    </DashboardLayout>
  );
}

const Rows = ({ children }: { children: ReactNode }) => <ul className="-my-4 divide-y">{children}</ul>;

const linkRow = 'nav-link flex min-h-16 w-full items-center gap-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50';

function RowText({ title, detail }: { title: string; detail: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-medium">{title}</span>
      <span className="block truncate text-sm text-muted-foreground">{detail}</span>
    </span>
  );
}

/** The duty manager gets order and stock alerts along with the admins. */
function ManagerAlerts() {
  const id = useId();
  const { data: handover, error } = useOrderHandoverSettings();
  const { data: managersPage } = useUsers({ page: 1, limit: 100, role: USER_ROLE.MANAGER, status: 'true' });
  const update = useUpdateOrderHandoverSettings();
  // Switched on, but which manager is still to be chosen: nothing is saved yet.
  const [choosing, setChoosing] = useState(false);

  const managers = managersPage?.items;
  const shown = update.isPending ? update.variables : handover;
  const on = choosing || Boolean(shown?.enabled);

  const save = (managerId: string | null) => {
    update.mutate({ enabled: managerId !== null, manager_id: managerId }, {
      onSuccess: () => {
        setChoosing(false);
        const manager = managers?.find((item) => item.id === managerId);
        toast.success(manager ? `${manager.full_name} now gets order and stock alerts.` : 'Only admins get alerts now.');
      },
    });
  };
  const flip = (next: boolean) => {
    update.reset();
    if (!next) {
      setChoosing(false);
      if (handover?.enabled) save(null);
    } else if (managers?.length === 1) save(managers[0].id);
    else setChoosing(true);
  };

  return (
    <li className="space-y-3 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id={`${id}-label`} className="text-[15px] font-medium">Alert a manager too</p>
          <p id={`${id}-detail`} className="mt-0.5 text-sm text-muted-foreground">They get order and stock alerts along with the admins. Payment problems only go to admins.</p>
        </div>
        <Switch on={on} onChange={flip} labelledBy={`${id}-label`} describedBy={`${id}-detail`} disabled={!handover || !managers || update.isPending} />
      </div>
      {on && managers && (managers.length === 0 ? (
        <p className="text-sm">There are no managers yet. <Link to="/users" className="font-medium text-primary underline underline-offset-4">Add one in Users</Link></p>
      ) : (
        <Select value={shown?.manager_id ?? ''} onValueChange={save} disabled={update.isPending}>
          <SelectTrigger aria-label="Manager who gets the alerts" className="w-full"><SelectValue placeholder="Choose a manager" /></SelectTrigger>
          <SelectContent>
            {managers.map((manager) => <SelectItem key={manager.id} value={manager.id}>{manager.full_name}</SelectItem>)}
          </SelectContent>
        </Select>
      ))}
      {update.error
        ? <ErrorNotice>{errorMessage(update.error, 'That could not be saved. Check your connection and try again.')}</ErrorNotice>
        : error && !handover && <ErrorNotice>{errorMessage(error, 'This setting couldn’t be loaded. Check your connection and refresh the page.')}</ErrorNotice>}
    </li>
  );
}

function Homepage() {
  const { data: hero, error } = useStorefrontHeroSettings();
  const [editing, setEditing] = useState(false);
  return (
    <li>
      <button type="button" className={linkRow} disabled={!hero} onClick={() => setEditing(true)}>
        <ProductPhoto url={hero?.image_url ?? undefined} />
        <RowText title="Homepage" detail={hero ? hero.title.replace(/\s*\n\s*/g, ' ') || 'Photo and headline' : error ? 'Couldn’t be loaded' : 'Loading…'} />
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      {editing && hero && <HomepageDialog hero={hero} onClose={() => setEditing(false)} />}
    </li>
  );
}

function FreeDelivery() {
  const { data } = useFreeDeliveryThreshold();
  return (
    <li>
      <Link to="/promotions" className={linkRow}>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Truck className="size-5" strokeWidth={1.6} aria-hidden="true" /></span>
        <RowText title="Free delivery" detail={!data ? 'Set in Promotions' : data.threshold > 0 ? `On orders from ${formatMoney(data.threshold, { whole: true })}` : 'Off'} />
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

function Account() {
  const { user } = useAuth();
  const email = user?.email ?? '';
  const sendLink = useMutation({ mutationFn: () => apiClient.post('/api/auth/forgot-password', { email }) });
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3.5">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{getInitials(user?.full_name, email)}</span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-medium">{user?.full_name}</p>
          <p className="truncate text-sm text-muted-foreground">{email}</p>
          <p className="text-sm text-muted-foreground">{user?.role === USER_ROLE.MANAGER ? 'Manager' : 'Admin'}</p>
        </div>
      </div>
      {sendLink.isSuccess ? (
        <p role="status" className="text-sm text-muted-foreground">Check {email} for a link to choose a new password. It works for one hour.</p>
      ) : (
        <Button variant="outline" needsInternet disabled={!email || sendLink.isPending} onClick={() => sendLink.mutate()}>
          {sendLink.isPending ? 'Sending…' : 'Change password by email'}
        </Button>
      )}
      {sendLink.error && <ErrorNotice>{errorMessage(sendLink.error, 'The email could not be sent. Check your connection and try again.')}</ErrorNotice>}
    </div>
  );
}
