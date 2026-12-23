import pdfMake from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { Order } from "./order";
import { money } from "./format";

pdfMake.addVirtualFileSystem(fonts);
export async function downloadInvoice(
  order: Order,
  items: Order["items"],
  stage: string,
  total: number,
  confirmed: boolean,
) {
  const p = order.payer;
  const now = new Date();
  const right = (text: string) => ({ text, alignment: "right" as const });
  const green = "#103f36";
  await pdfMake
    .createPdf({
      pageMargins: [34, 40, 34, 40],
      footer: (page: number, pages: number) => ({
        text: order.invoice.number + "   ·   " + page + " / " + pages,
        alignment: "right",
        fontSize: 9,
        color: "#536663",
        margin: [0, 8, 34, 0],
      }),
      defaultStyle: { fontSize: 10, color: "#203932" },
      content: [
        {
          text: order.brand.toUpperCase() + "    /    КАБИНЕТ ПОКУПАТЕЛЯ",
          bold: true,
          color: "#087354",
        },
        {
          text:
            (confirmed ? "Итоговый счёт № " : "Предварительный счёт № ") +
            order.invoice.number,
          fontSize: 23,
          bold: true,
          margin: [0, 14, 0, 6],
        },
        {
          text:
            "Заявка №" +
            order.number +
            "   ·   " +
            stage +
            "   ·   " +
            now.toLocaleString("ru-RU"),
          margin: [0, 0, 0, 18],
        },
        { text: "Поставщик: " + order.supplier.name },
        ...(order.buyer ? ["Покупатель: " + order.buyer.name] : []),
        { text: "Плательщик: " + p.name, bold: true, margin: [0, 6, 0, 3] },
        "ИНН " + p.inn + "    КПП " + p.kpp,
        p.address + "    ·    " + p.email,
        {
          margin: [0, 20, 0, 12],
          layout: "lightHorizontalLines",
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: [16, "*", 48, 60, 67],
            body: [
              ["№", "Товар поставщика", "Кол-во", "Цена", "Сумма"].map(
                (text, index) => ({
                  text,
                  bold: true,
                  fillColor: green,
                  color: "white",
                  alignment: index > 1 ? "right" : "left",
                  margin: [0, 5, 0, 5],
                }),
              ),
              ...items.map((i) => [
                String(i.id),
                {
                  text: i.supplierName!,
                  margin: [0, 4, 0, 4] as [number, number, number, number],
                },
                right(i.quantity + " " + i.unit),
                right(money(i.unitPriceKopecks)),
                right(money(i.lineTotalKopecks)),
              ]),
            ],
          },
        },
        {
          unbreakable: true,
          stack: [
            {
              text: "Итого: " + money(total),
              alignment: "right",
              bold: true,
              fontSize: 18,
              color: green,
            },
            {
              text:
                "Включено позиций: " +
                items.length +
                " из " +
                order.items.length +
                (items.length < order.items.length
                  ? ". В сумму входят только позиции этого счёта."
                  : "."),
              margin: [0, 15, 0, 8],
            },
            {
              text: order.invoice.note,
              bold: true,
              color: "#865000",
            },
          ],
        },
      ],
    })
    .download("Счёт-" + order.invoice.number + "-" + now.getTime() + ".pdf");
}
