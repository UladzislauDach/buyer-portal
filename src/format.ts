const rub = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const money = (amount: number | null) =>
  amount === null ? "—" : rub.format(amount / 100);
