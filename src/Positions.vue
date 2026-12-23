<script setup lang="ts">
import { ref, computed } from "vue";
import order from "./order.json";
import { money } from "./format";
const props = defineProps<{
  known: boolean;
  confirmed: boolean;
  count: number;
}>();
const excluded = defineModel<number[]>("excluded", { required: true });
const pricedIds = order.items
  .filter((item) => item.status === "matched")
  .map((item) => item.id);
const allSelected = computed({
  get: () => excluded.value.length === 0,
  set: (checked: boolean) => {
    excluded.value = checked ? [] : [...pricedIds];
  },
});
const filter = ref("all");
const pending = computed(() => (props.confirmed ? "Отдельно" : "В подборе"));
const rows = computed(() =>
  order.items.filter(
    (i) =>
      filter.value === "all" ||
      filter.value === (props.known ? i.status : "pending"),
  ),
);

type Item = (typeof order.items)[number];
const drawer = ref<HTMLDialogElement>();
const current = ref<Item>();
const draft = ref("");
const issue = ref("");
const notes = ref<Record<number, string>>({});
const key = (id: number) => "buyer:" + order.number + ":note:" + id;
try {
  for (const item of order.items)
    notes.value[item.id] = localStorage.getItem(key(item.id)) ?? "";
} catch {
  issue.value = "Хранилище браузера недоступно.";
}
function closeOnBackdrop(event: MouseEvent) {
  const dialog = drawer.value;
  if (!dialog || event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  if (x < left || x >= right || y < top || y >= bottom) dialog.close();
}

function show(item: Item) {
  current.value = item;
  draft.value = notes.value[item.id] ?? "";
  drawer.value?.showModal();
  if (drawer.value) drawer.value.scrollTop = 0;
}
function save() {
  if (!current.value) return;
  const id = current.value.id;
  const value = draft.value.trim();
  try {
    if (value) localStorage.setItem(key(id), value);
    else localStorage.removeItem(key(id));
    notes.value[id] = value;
    issue.value = "";
    drawer.value?.close();
  } catch {
    issue.value =
      "Не удалось сохранить заметку. Проверьте доступ к хранилищу браузера.";
  }
}
</script>
<template>
  <section id="items">
    <div class="bar">
      <h2>Состав заявки</h2>
      <select v-model="filter" aria-label="Фильтр позиций">
        <option value="all">Все позиции · {{ order.items.length }}</option>
        <option v-if="count" value="matched">Подобрано · {{ count }}</option>
        <option value="pending">
          {{ known ? pending : "На проверке" }} ·
          {{ order.items.length - count }}
        </option>
      </select>
    </div>
    <div class="selection" v-if="known">
      <label class="choice">
        <input
          type="checkbox"
          v-model="allSelected"
          :indeterminate="excluded.length > 0 && excluded.length < count"
          :disabled="confirmed"
        />
        Все товары с ценой ({{ count - excluded.length }} из {{ count }})
      </label>
      <span
        >Подобрано {{ count }} из {{ order.items.length }} ·
        {{
          confirmed ? "Состав зафиксирован" : "Отметьте товары для счёта"
        }}</span
      >
    </div>
    <table>
      <thead>
        <tr>
          <th>Ваша заявка</th>
          <th>Предложение поставщика</th>
          <th>Кол-во</th>
          <th>Цена</th>
          <th>Сумма</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in rows" :key="item.id">
          <td data-label="Ваша заявка">
            <div class="choice">
              <input
                v-if="known && item.status === 'matched'"
                :aria-label="'В счёт: ' + item.clientName"
                type="checkbox"
                :checked="!excluded.includes(item.id)"
                :disabled="confirmed"
                @change="
                  excluded = excluded.includes(item.id)
                    ? excluded.filter((id) => id !== item.id)
                    : [...excluded, item.id]
                "
              />
              <button class="product" @click="show(item)">
                {{ item.clientName
                }}<span v-if="notes[item.id]">Есть заметка</span>
              </button>
            </div>
          </td>
          <td data-label="Предложение поставщика">
            <template v-if="known && item.supplierName"
              >{{ item.supplierName
              }}<span
                >{{ item.supplierSku }} · Отгрузка через
                {{ item.shippingEta }}</span
              ></template
            >
            <em v-else
              >{{ known ? pending : "На проверке" }} ·
              {{ confirmed ? "вне счёта" : "цена уточняется" }}</em
            >
          </td>
          <td data-label="Кол-во">{{ item.quantity }} {{ item.unit }}</td>
          <td data-label="Цена">
            {{ known ? money(item.unitPriceKopecks) : "—" }}
          </td>
          <td data-label="Сумма">
            <b>{{ known ? money(item.lineTotalKopecks) : "—" }}</b>
          </td>
        </tr>
      </tbody>
    </table>
    <dialog ref="drawer" aria-labelledby="product-name" @click="closeOnBackdrop">
      <div class="bar">
        Позиция №{{ current?.id
        }}<button @click="drawer?.close()">Закрыть</button>
      </div>
      <template v-if="current">
        <h3>Вы запросили</h3>
        <h2 id="product-name">{{ current.clientName }}</h2>
        <p>{{ current.quantity }} {{ current.unit }}</p>
        <h3>Предложение поставщика</h3>
        <template v-if="known && current.supplierName">
          <b>{{ current.supplierName }}</b>
          <p>Артикул {{ current.supplierSku }}</p>
          <p>
            {{ current.quantity }} × {{ money(current.unitPriceKopecks) }} =
            <b>{{ money(current.lineTotalKopecks) }}</b><br />Отгрузка через
            {{ current.shippingEta }}
          </p>
        </template>
        <p v-else>
          {{ known ? pending : "На проверке" }} · цена и срок уточняются
        </p>
        <h3>Характеристики · демо</h3>
        <p>Назначение — наружная канализация. Упаковка — заводская.</p>
        <form @submit.prevent="save">
          <label
            >Личная заметка<textarea
              maxlength="500"
              v-model="draft"
              rows="4"
              placeholder="Например, уточнить диаметр"
            />
          </label>
          <p>
            Видна только в этом браузере. Менеджер её не получит, в счёт она не
            попадёт.
          </p>
          <p v-if="issue" role="alert">{{ issue }}</p>
          <div class="actions">
            <button>Сохранить</button
            ><button
              type="button"
              v-if="notes[current.id]"
              @click="
                draft = '';
                save();
              "
            >
              Удалить заметку
            </button>
          </div>
        </form>
      </template>
    </dialog>
  </section>
</template>
