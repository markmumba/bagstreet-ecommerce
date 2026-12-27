import { pushToMany } from './sse';
import { wakeEmailOutbox } from '../services/email-outbox';
import { pushToPhones } from '../services/web-push';
import type { PushMessage } from '../features/push/push-message';

/**
 * What may only happen once a transaction has committed: live pushes to staff screens
 * and phones, and waking
 * the email outbox so queued emails go out now rather than on the next poll. Code running inside a
 * transaction records these here; whoever owns the transaction calls `run()` after it commits.
 */
export class AfterCommit {
    private readonly pushes: { userIds: number[]; event: string; data: object }[] = [];
    private readonly phones: { userIds: number[]; message: PushMessage }[] = [];
    private outbox = false;

    push(userIds: number[], event: string, data: object) {
        if (userIds.length > 0) this.pushes.push({ userIds, event, data });
    }

    /** A notification on the phones these staff turned it on for. */
    pushPhones(userIds: number[], message: PushMessage) {
        if (userIds.length > 0) this.phones.push({ userIds, message });
    }

    /** An email was queued in this transaction. */
    wakeOutbox() {
        this.outbox = true;
    }

    run() {
        if (this.outbox) wakeEmailOutbox();
        for (const push of this.pushes) pushToMany(push.userIds, push.event, push.data);
        // Not awaited: a slow push service must not hold up the payment that caused the alert.
        for (const phone of this.phones) void pushToPhones(phone.userIds, phone.message);
    }
}
