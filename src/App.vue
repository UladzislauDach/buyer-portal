<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from "vue";
import type { Order } from "./order";
const { order } = defineProps<{ order: Order }>();
import Positions from "./Positions.vue";
import { money } from "./format";

const matched = order.items.filter((item) => item.status === "matched");
const pendingCount = order.items.length - matched.length;
const stages = [
  {
    label: "Заявка получена",
    title: "Заявка получена",
    hint: "Сверяем список и количество. Затем запросим цены у поставщиков. От вас пока ничего не требуется.",
  },
  {
    label: "Подбор товара",
    title: "Подбор товара",
    hint: !matched.length
      ? "Ищем предложения поставщиков. От вас пока ничего не требуется."
      : pendingCount
        ? "Часть товаров уже подобрана. Проверьте предложение, пока мы ищем остальные товары."
        : "Сверьте предложение с заявкой и перейдите к согласованию.",
  },
  {
    label: "Согласуйте поставку",
    title: "Проверьте предложение",
    hint: pendingCount
      ? "Согласуйте поставку предложенных товаров или дождитесь завершения подбора."
      : "Все товары подобраны. Проверьте предложение и согласуйте поставку.",
  },
  {
    label: "Поставка согласована",
    title: "Состав поставки согласован",
    hint:
      order.paymentStatus === "paid"
        ? "Оплата получена. Готовим товары к отгрузке."
        : "Скачайте итоговый счёт. Подготовка к отгрузке начнётся после оплаты.",
  },
];

const accountPath = "#/account";
const orderPath = accountPath + "/orders/" + encodeURIComponent(order.number);
const route = ref("");
function navigate() {
  if (!location.hash) history.replaceState(null, "", orderPath);
  route.value = location.hash;
  document.title =
    (route.value === accountPath
      ? "Личный кабинет"
      : route.value === orderPath
        ? "Заявка №" + order.number
        : "Заявка не найдена") +
    " · " +
    order.brand;
  window.scrollTo(0, 0);
}
navigate();
window.addEventListener("hashchange", navigate);
onUnmounted(() => window.removeEventListener("hashchange", navigate));
function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView();
}
const step = ref(0);
const stage = computed(() => stages[step.value]!);
const confirmed = computed(() => step.value === 3);
const total = matched.reduce((sum, item) => sum + item.lineTotalKopecks!, 0);
const payer = order.payer;
const busy = ref(false);
const error = ref("");
watch(step, () => {
  error.value = "";
});
async function download() {
  if (busy.value || !step.value || !matched.length) return;
  const snapshot = [
    order,
    matched,
    stage.value.label,
    total,
    confirmed.value,
  ] as const;
  busy.value = true;
  error.value = "";
  try {
    const { downloadInvoice } = await import("./invoice");
    await downloadInvoice(...snapshot);
  } catch {
    error.value =
      "Не удалось создать счёт. Проверьте соединение и повторите попытку.";
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <header>
    <div class="wrap bar">
      <strong
        ><span class="logo">{{ order.brand[0] }}</span
        >{{ order.brand }}</strong
      ><span>Кабинет покупателя</span
      ><a
        v-if="route === orderPath"
        :href="orderPath"
        @click.prevent="scrollToSection('payer')"
        >Реквизиты</a
      >
    </div>
  </header>
  <main class="wrap">
    <template v-if="route === accountPath">
      <div class="bar heading">
        <h1>Личный кабинет</h1>
        <span>{{ order.buyer?.name ?? payer.name }}</span>
      </div>
      <section>
        <h2>Мои заявки</h2>
        <a class="bar order-link" :href="orderPath"
          ><strong>Заявка №{{ order.number }}</strong
          ><span>{{ stage.label }}</span
          ><span>Позиций: {{ order.items.length }}</span
          ><span>Открыть →</span></a
        >
      </section>
    </template>
    <section v-else-if="route !== orderPath">
      <h1>Заявка не найдена</h1>
      <a :href="accountPath">Личный кабинет</a>
    </section>
    <template v-else>
      <nav class="crumbs" aria-label="Навигация по кабинету">
        <a :href="accountPath">Личный кабинет</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Заявка №{{ order.number }}</span>
      </nav>
      <div class="bar heading">
        <h1>Заявка №{{ order.number }}</h1>
      </div>
      <aside class="bar demo" aria-label="Управление демо">
        <div>
          <strong>Для проверки демо</strong>
          <div>В кабинете покупателя этой панели не будет.</div>
        </div>
        <label
          >Этап заявки в демо
          <select v-model="step">
            <option
              v-for="(s, index) in stages"
              :key="s.label"
              :value="index"
              :disabled="index > 1 && !matched.length"
            >
              {{ index + 1 }}. {{ s.label }}
            </option>
          </select></label
        >
        <button v-if="step === 0" @click="step = 1">
          Имитировать подбор {{ matched.length }} из
          {{ order.items.length }} товаров</button
        ><button v-else @click="step = 0">Начать демо заново</button>
      </aside>
      <div class="grid" id="summary" aria-live="polite">
        <section>
          <h2>{{ stage.title }}</h2>
          <ol>
            <li
              v-for="(s, index) in stages"
              :key="s.label"
              :aria-current="index === step ? 'step' : undefined"
              :class="{ active: index <= step }"
            >
              {{ index < step ? "✓ " : "" }}{{ s.label }}
            </li>
          </ol>
          <p>{{ stage.hint }}</p>
          <div class="actions">
            <button v-if="step === 1 && matched.length" @click="step = 2">
              Проверить предложение
            </button>
            <template v-if="step === 2"
              ><button @click="step = 3">Согласовать поставку</button
              ><button v-if="pendingCount" @click="step = 1">
                Ждать подбора
              </button></template
            >

            <a :href="orderPath" @click.prevent="scrollToSection('items')"
              >К товарам</a
            >
          </div>
        </section>
        <section class="bill">
          <div class="bar">
            {{ confirmed ? "Согласовано" : "Предварительный итог" }}
            <small>{{
              !step || !matched.length
                ? "Счёт ещё не сформирован"
                : !confirmed
                  ? "Оплата пока не требуется"
                  : order.paymentStatus === "unpaid"
                    ? "Ожидается оплата"
                    : "Оплачено"
            }}</small>
          </div>
          <b class="total">{{
            !step || !matched.length ? "Расчёт впереди" : money(total)
          }}</b>
          <div v-if="step && matched.length">
            Позиций в счёте: {{ matched.length }} из {{ order.items.length }}.
            <span v-if="pendingCount">{{
              confirmed
                ? "Товары без предложения в счёт не вошли. Если подберём их, предложим отдельно."
                : "Подбор продолжается. В сумму входят только подобранные товары, поэтому итог может измениться."
            }}</span>
          </div>
          <button
            v-if="step && matched.length"
            class="download"
            :disabled="busy || !matched.length"
            @click="download"
          >
            {{
              busy
                ? "Формируем PDF…"
                : confirmed
                  ? "Скачать счёт · PDF"
                  : "Скачать предварительный счёт · PDF"
            }}
          </button>
          <div role="alert" v-if="error">{{ error }}</div>
          <span v-if="step && matched.length"
            >№ {{ order.invoice.number }} · {{ order.invoice.note }}</span
          >
        </section>
      </div>
      <Positions
        :order="order"
        :key="step"
        :known="!!step"
        :confirmed="confirmed"
        :count="step ? matched.length : 0"
      />
      <div class="bar recap" v-if="step && matched.length">
        <b
          >В счёте {{ matched.length }} из {{ order.items.length }} ·
          {{ money(total) }}</b
        >
        <a :href="orderPath" @click.prevent="scrollToSection('summary')"
          >К итогу и счёту ↑</a
        >
      </div>
      <section id="payer">
        <template v-if="order.buyer"
          ><h2>Покупатель</h2>
          <h3>{{ order.buyer.name }}</h3>
          <h2>Плательщик</h2></template
        >
        <h2 v-else>Покупатель и плательщик</h2>
        <h3>{{ payer.name }}</h3>
        <dl>
          <div
            v-for="(value, key) in {
              ИНН: payer.inn,
              КПП: payer.kpp,
              Адрес: payer.address,
              'Электронная почта': payer.email,
            }"
            :key="key"
          >
            <dt>{{ key }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>
      </section>
    </template>
  </main>
</template>
