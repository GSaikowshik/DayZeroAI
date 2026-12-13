export function formatMoney(val: number, currency: string): string {
  const symbol = currency === 'INR' ? '₹' : '$';
  if (currency === 'INR') {
    if (val >= 10_000_000) return `${symbol}${(val / 10_000_000).toFixed(2)} Cr`;
    if (val >= 100_000) return `${symbol}${(val / 100_000).toFixed(2)} L`;
    return `${symbol}${val.toLocaleString('en-IN')}`;
  }
  if (val >= 1_000_000) return `${symbol}${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${symbol}${(val / 1_000).toFixed(1)}K`;
  return `${symbol}${val.toLocaleString('en-US')}`;
}
