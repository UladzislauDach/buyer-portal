import { createApp } from "vue";
import App from "./App.vue";
import { loadOrder } from "./order";
import "./style.css";

async function start() {
  const root = document.querySelector<HTMLElement>("#app")!;
  root.textContent = "Загружаем заявку…";
  try {
    const order = await loadOrder();
    createApp(App, { order }).mount(root);
  } catch {
    const retry = document.createElement("button");
    retry.textContent = "Повторить загрузку";
    retry.onclick = start;
    root.replaceChildren("Не удалось загрузить заявку. ", retry);
  }
}
void start();
