/** The source has a year 0, which stands for the start of the Common Era. */
export function yearLabel(year: number): string {
  if (year < 0) return `${year <= -10000 ? (-year).toLocaleString('en-US') : -year} BCE`;
  return year < 1000 ? `${year || 1} CE` : String(year);
}

export function people(n: number): string {
  if (n >= 9.995e8) return `${(n / 1e9).toFixed(2)} billion`;
  if (n >= 9.95e6) return `${Math.round(n / 1e6)} million`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  const digits = n >= 1e5 ? 1e4 : n >= 1e4 ? 1e3 : 100;
  return (Math.round(n / digits) * digits).toLocaleString('en-US');
}
