<script setup lang="ts">
import { ref, computed, watch } from "vue";
import order from "./order.json";
import Positions from "./Positions.vue";
import { money } from "./format";

const stages = [
  {
    label: "Получена",
    title: "Заявка получена",
    hint: "Сверяем список и количество. Затем запросим цены у поставщиков. От вас пока ничего не требуется.",
  },
  {
    label: "Подбор",
    title: "Подбираем товары",
    hint: "Сверьте предложенные товары с вашей заявкой. Мы ещё ищем одну позицию. Пока ничего оплачивать не нужно.",
  },
  {
    label: "Согласование",
    title: "Проверьте предложение",
    hint: "Можно согласовать с менеджером поставку выбранных позиций или дождаться подбора последней.",
  },
  {
    label: "Подтверждена",
    title: "Состав поставки согласован",
    hint: "В этом сценарии вы согласовали выбранные позиции. Остальные рассмотрим отдельно. После оплаты начнём подготовку к отгрузке.",
  },
];

const matched = order.items.filter((item) => item.status === "matched");
const storageKey = "buyer:" + order.number + ":selection:v1";
const storageIssue = ref(false);
const step = ref(1);
const excluded = ref<number[]>([]);
try {
  const raw = localStorage.getItem(storageKey);
  if (raw) {
    const saved = JSON.parse(raw);
    if (
      Number.isInteger(saved?.step) &&
      stages[saved.step] &&
      Array.isArray(saved.excluded)
    ) {
      excluded.value = matched
        .filter((item) => saved.excluded.includes(item.id))
        .map((item) => item.id);
      step.value =
        saved.step === 3 && excluded.value.length === matched.length
          ? 1
          : saved.step;
    }
  }
} catch {
  storageIssue.value = true;
}
watch([step, excluded], () => {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ step: step.value, excluded: excluded.value }),
    );
    storageIssue.value = false;
  } catch {
    storageIssue.value = true;
  }
});
function resetSelection() {
  step.value = 1;
  excluded.value = [];
  error.value = "";
}
const stage = computed(() => stages[step.value]!);
const confirmed = computed(() => step.value === 3);
const priced = computed(() => (step.value ? matched : []));
const emptySelection = computed(() => excluded.value.length === matched.length);
const selected = computed(() =>
  priced.value.filter((i) => !excluded.value.includes(i.id)),
);
const total = computed(() =>
  selected.value.reduce((sum, i) => sum + i.lineTotalKopecks!, 0),
);
const payer = order.payer;
const busy = ref(false);
const error = ref("");
async function download() {
  if (busy.value || !selected.value.length) return;
  const snapshot = [selected.value, stage.value.label, total.value] as const;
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
      <strong><span class="logo">А</span>Авер</strong
      ><span>Кабинет покупателя</span><a href="#payer">Реквизиты</a>
    </div>
  </header>
  <main class="wrap">
    <div class="bar heading">
      <h1>Заявка №{{ order.number }}</h1>
      <label
        >Демо-сценарий
        <select
          v-model="step"
          :aria-describedby="emptySelection ? 'selection-hint' : undefined"
        >
          <option
            v-for="(s, index) in stages"
            :key="s.label"
            :value="index"
            :disabled="index === 3 && emptySelection"
          >
            {{ s.label }}
          </option>
        </select></label
      >
    </div>
    <p v-if="emptySelection" role="status" id="selection-hint">
      Чтобы перейти к сценарию «Подтверждена», выберите хотя бы один товар
      <a v-if="step" href="#items">в составе заявки</a
      ><span v-else>на этапе «Подбор»</span>.
    </p>
    <p v-if="storageIssue" role="alert">
      Не удалось сохранить или восстановить выбор в этом браузере.
    </p>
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
          <button
            v-if="step === 1"
            @click="step = 2"
            :disabled="!selected.length"
          >
            Проверить предложение
          </button>
          <template v-if="step === 2"
            ><button @click="step = 3" :disabled="!selected.length">
              Согласовать в демо</button
            ><button @click="step = 1">Ждать подбора</button></template
          >
          <button v-if="confirmed" @click="step = 2">Изменить состав</button>
          <a href="#items">К товарам</a>
        </div>
      </section>
      <section class="bill">
        <div class="bar">
          {{ confirmed ? "Согласовано" : "Предварительный итог" }}
          <small>{{
            !step
              ? "Счёт готовится"
              : order.paymentStatus === "unpaid"
                ? "Не оплачено"
                : "Оплачено"
          }}</small>
        </div>
        <b class="total">{{
          !step
            ? "Расчёт впереди"
            : selected.length
              ? money(total)
              : "Выберите товары"
        }}</b>
        <div v-if="step">
          В счёте {{ selected.length }} из {{ order.items.length }} позиций.
          {{
            confirmed
              ? "Остальные рассмотрим отдельно."
              : "После подбора последней позиции сумма может измениться."
          }}
        </div>
        <button
          v-if="step"
          class="download"
          :disabled="busy || !selected.length"
          @click="download"
        >
          {{ busy ? "Формируем PDF…" : "Скачать счёт · PDF" }}
        </button>
        <div role="alert" v-if="error">{{ error }}</div>
        <span v-if="step"
          >№ {{ order.invoice.number }} · Учебный, не для оплаты</span
        >
      </section>
    </div>
    <Positions
      :key="step"
      v-model:excluded="excluded"
      :known="!!step"
      :confirmed="confirmed"
      :count="priced.length"
    />
    <div class="bar recap" v-if="step">
      <b>{{
        selected.length
          ? "В счёте: " +
            selected.length +
            " из " +
            order.items.length +
            " · " +
            money(total)
          : "Выберите хотя бы один товар"
      }}</b>
      <a href="#summary">К итогу и счёту ↑</a>
    </div>
    <section id="payer">
      <h2>Покупатель и плательщик</h2>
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
    <div class="bar recap">
      <span>Этап и выбор товаров сохраняются в этом браузере.</span>
      <button @click="resetSelection">Сбросить этап и выбор</button>
    </div>
  </main>
</template>
