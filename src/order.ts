import type example from "../public/order.json";
type Payload = Omit<typeof example, "buyer"> & {
  buyer: { name: string } | null;
};
export async function loadOrder() {
  const response = await fetch("./order.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Order unavailable");
  const data: Payload = await response.json();
  if (
    !data.number ||
    !data.brand ||
    !data.payer?.name ||
    !data.supplier?.name ||
    !data.invoice?.number ||
    data.currency !== "RUB" ||
    !["paid", "unpaid"].includes(data.paymentStatus) ||
    !Array.isArray(data.items) ||
    !data.items.length
  )
    throw new Error("Invalid order");
  const ids = new Set<number>();
  const items = data.items.map((item) => {
    if (
      !Number.isInteger(item.id) ||
      ids.has(item.id) ||
      !item.clientName ||
      !item.unit ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0
    )
      throw new Error("Invalid item");
    ids.add(item.id);
    if (item.status === "pending")
      return {
        ...item,
        supplierName: null,
        supplierSku: null,
        shippingEta: null,
        unitPriceKopecks: null,
        lineTotalKopecks: null,
      };
    const price = item.unitPriceKopecks;
    if (
      item.status !== "matched" ||
      !item.supplierName ||
      price === null ||
      !Number.isSafeInteger(price) ||
      price < 0
    )
      throw new Error("Invalid offer");
    return { ...item, lineTotalKopecks: Math.round(price * item.quantity) };
  });
  return { ...data, items };
}
export type Order = Awaited<ReturnType<typeof loadOrder>>;
