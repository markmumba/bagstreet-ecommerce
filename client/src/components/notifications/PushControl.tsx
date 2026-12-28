import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorNotice, SuccessNotice, errorMessage } from '@/components/ui/notice';
import { Switch } from '@/components/ui/switch';
import { useIsPushOn, usePushKey, useSendTestPush, useSetPush } from '@/hooks/usePush';
import { pushSupport } from '@/lib/push';

/** Turns notifications on or off for the phone or computer in use. Hidden until the server has keys. */
export function PushControl() {
  const { data: publicKey } = usePushKey();
  if (!publicKey) return null;

  const support = pushSupport();
  if (support === 'needs-home-screen') {
    return (
      <div className="text-sm">
        <p className="font-medium">Get alerts on this phone</p>
        <p className="mt-1 text-muted-foreground">
          In Safari, tap Share, then Add to Home Screen. Open the admin from the new icon and turn alerts on here.
        </p>
      </div>
    );
  }
  if (support === 'unsupported') {
    return <p className="text-sm text-muted-foreground">This browser can't show alerts while the admin is closed.</p>;
  }
  return <PushSwitch publicKey={publicKey} />;
}

function PushSwitch({ publicKey }: { publicKey: string }) {
  const labelId = useId();
  const { data: isOn = false, isLoading } = useIsPushOn();
  const setPush = useSetPush(publicKey);
  const test = useSendTestPush(publicKey);
  const error = setPush.error ?? test.error;

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 text-sm">
          <p id={labelId} className="text-[15px] font-medium">Alerts on this device</p>
          <p className="mt-0.5 text-muted-foreground" aria-live="polite">
            {setPush.isPending && setPush.variables
              ? 'Connecting this device. The first time can take up to a minute.'
              : 'New orders, payment problems and low stock, even when the admin is closed.'}
          </p>
        </div>
        <Switch on={isOn} labelledBy={labelId} disabled={isLoading || setPush.isPending} onChange={(next) => {
          test.reset();
          setPush.mutate(next);
        }} />
      </div>
      {isOn && (
        <Button type="button" variant="outline" size="sm" disabled={test.isPending} onClick={() => test.mutate()}>
          {test.isPending ? 'Sending…' : 'Send a test'}
        </Button>
      )}
      {error && <ErrorNotice>{errorMessage(error, 'That did not work. Check your connection and try again.')}</ErrorNotice>}
      {test.isSuccess && isOn && !error && <SuccessNotice>Test sent. It should arrive in a few seconds.</SuccessNotice>}
    </div>
  );
}
