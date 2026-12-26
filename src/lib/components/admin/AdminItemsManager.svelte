<script>
  import { Eye, EyeOff, MapPin, Package, Pencil, Plus, Search, Trash2 } from '@lucide/svelte';

  let {
    items = [],
    displayedItems = [],
    itemSearch = $bindable(''),
    itemFilter = $bindable('all'),
    deletingId = '',
    onOpenAddModal = () => {},
    onStartEditItem = () => {},
    onToggleItemStatus = () => {},
    onRemoveItem = () => {},
  } = $props();

  let activeCount = $derived(items.filter((i) => i.is_active !== false).length);
  let archivedCount = $derived(items.filter((i) => i.is_active === false).length);
</script>

<div class="space-y-5 animate-fade-in-up">
  <!-- Modern Inventory Toolbar -->
  <div class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
    <div class="relative flex-1 max-w-md">
      <Search size={16} class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        bind:value={itemSearch}
        placeholder="ค้นหาชื่ออุปกรณ์ หมวดหมู่ หรือสถานที่..."
        class="w-full rounded-xl border border-input bg-muted/50 py-2 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:outline-none transition"
      />
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <div class="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1">
        <button
          type="button"
          class="min-h-8 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] {itemFilter === 'all' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          onclick={() => (itemFilter = 'all')}
        >
          ทั้งหมด ({items.length})
        </button>
        <button
          type="button"
          class="min-h-8 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] {itemFilter === 'active' ? 'bg-emerald-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          onclick={() => (itemFilter = 'active')}
        >
          เปิดให้ยืม ({activeCount})
        </button>
        <button
          type="button"
          class="min-h-8 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] {itemFilter === 'archived' ? 'bg-amber-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          onclick={() => (itemFilter = 'archived')}
        >
          ซ่อนแล้ว ({archivedCount})
        </button>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-xs hover:brightness-110 active:scale-[0.97] transition"
        onclick={onOpenAddModal}
      >
        <Plus size={15} /> เพิ่มอุปกรณ์
      </button>
    </div>
  </div>

  {#if displayedItems.length === 0}
    <div class="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-muted-foreground">
      <div class="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary">
        <Package size={22} />
      </div>
      <p class="font-bold text-foreground">
        {itemSearch.trim()
          ? `ไม่พบอุปกรณ์ที่ตรงกับ "${itemSearch}"`
          : itemFilter === 'archived'
            ? 'ไม่มีรายการอุปกรณ์ที่ซ่อนไว้'
            : 'ยังไม่มีอุปกรณ์ในระบบ'}
      </p>
      {#if !itemSearch.trim()}
        <button
          type="button"
          class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:brightness-110 active:scale-[0.97] transition"
          onclick={onOpenAddModal}
        >
          <Plus size={14} /> เพิ่มอุปกรณ์รายการแรก
        </button>
      {/if}
    </div>
  {:else}
    <div class="grid gap-4 md:grid-cols-2">
      {#each displayedItems as item (item.id)}
        {@const avail = Math.max(0, Number(item.available) || 0)}
        {@const tot = Math.max(1, Number(item.total) || 1)}
        {@const pct = Math.min(100, Math.round((avail / tot) * 100))}
        <article
          class="group flex flex-col justify-between gap-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md {item.is_active === false ? 'border-amber-200/80 bg-amber-50/30 opacity-85' : 'border-border hover:border-input'}"
        >
          <div class="flex items-start gap-4">
            <div class="h-18 w-18 shrink-0 overflow-hidden rounded-xl border border-border bg-muted p-1">
              {#if item.image}
                <img src={item.image} alt={item.name} class="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105" loading="lazy" decoding="async" />
              {:else}
                <div class="grid h-full w-full place-items-center text-muted-foreground">
                  <Package size={24} />
                </div>
              {/if}
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {item.category || 'ทั่วไป'}
                </span>
                {#if item.location}
                  <span class="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground">
                    <MapPin size={11} /> {item.location}
                  </span>
                {/if}
                {#if item.is_active === false}
                  <span class="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    ซ่อนอยู่
                  </span>
                {/if}
              </div>

              <h3 class="mt-1 truncate text-base font-bold text-foreground {item.is_active === false ? 'line-through text-muted-foreground' : ''}" title={item.name}>
                {item.name}
              </h3>

              {#if item.description}
                <p class="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{item.description}</p>
              {/if}

              <!-- Stock progress bar -->
              <div class="mt-2.5 flex items-center gap-2.5">
                <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    class="h-full rounded-full transition-all duration-300 {avail === 0 ? 'bg-destructive' : pct < 40 ? 'bg-warning' : 'bg-success'}"
                    style="width: {pct}%"
                  ></div>
                </div>
                <span class="font-mono text-xs font-bold tabular-nums {avail === 0 ? 'text-destructive' : 'text-success'}">
                  ว่าง {item.available}/{item.total}
                </span>
              </div>

              {#if Number(item.available) > Number(item.total)}
                <p class="mt-1 text-[11px] font-bold text-destructive">ข้อมูลไม่ถูกต้อง: จำนวนว่างมากกว่าจำนวนทั้งหมด</p>
              {/if}
            </div>
          </div>

          <!-- Card Action Footer -->
          <div class="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
            {#if item.is_active === false}
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 active:scale-[0.97] transition"
                disabled={deletingId === item.id}
                onclick={() => onToggleItemStatus(item, true)}
              >
                <Eye size={14} /> เปิดใช้งาน
              </button>
            {:else}
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted active:scale-[0.97] transition"
                disabled={deletingId === item.id}
                onclick={() => onToggleItemStatus(item, false)}
              >
                <EyeOff size={14} /> ซ่อน/เลิกใช้
              </button>
            {/if}

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-info hover:bg-blue-100/70 active:scale-[0.97] transition"
              aria-label="แก้ไข {item.name}"
              onclick={() => onStartEditItem(item)}
            >
              <Pencil size={14} /> แก้ไข
            </button>

            <button
              type="button"
              class="icon-btn text-destructive hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="ลบ {item.name}"
              disabled={deletingId === item.id}
              title="ลบรายการ"
              onclick={() => onRemoveItem(item)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>
