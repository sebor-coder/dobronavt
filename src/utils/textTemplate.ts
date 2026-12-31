export function formatCaptainText(
  template: string,
  captainName: string,
  droidName = 'Орби'
): string {
  const safeCaptain = captainName.trim() || 'Исследователь';
  const safeDroid = droidName.trim() || 'Орби';
  return template
    .replaceAll('{captainName}', safeCaptain)
    .replaceAll('[Имя]', safeCaptain)
    .replaceAll('{droidName}', safeDroid);
}

export function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

export function formatRussianNumber(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
}

/** Formats Russian multiplier phrases with correct agreement: "в 2 раза", "в 2,6 раза", "в 6 раз", "в 28 раз". */
export function formatTimesRu(value: number, digits = 1): string {
  const isNearInt = Math.abs(value - Math.round(value)) < 0.05;
  if (isNearInt) {
    const n = Math.round(value);
    return `в ${formatRussianNumber(n)} ${pluralizeRu(n, 'раз', 'раза', 'раз')}`;
  }
  const formatted = value.toFixed(digits).replace(/\.0+$/, '').replace('.', ',');
  return `в ${formatted} раза`;
}
