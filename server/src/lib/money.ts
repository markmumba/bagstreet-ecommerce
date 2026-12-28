const amount = new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Money in a sentence: "KES 3,900", with cents only when there are any. `currency` is for payments that arrived in another one. */
export const kes = (value: number, currency = 'KES') => `${currency} ${amount.format(value).replace(/\.00$/, '')}`;
