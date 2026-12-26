<script>
  import { CheckCircle2, Search, SlidersHorizontal, Package, ArrowUpRight } from '@lucide/svelte';
  import { ItemCard } from "#lib/components/loans";
  import { Button } from "#lib/components/ui";
  import { categories } from "../lib/mock-data.js";
  import { items, itemsLoaded, itemsLoading, selectedItems, toggleItem, toastMessage, user } from "../lib/stores.js";

  let search = "";
  let activeCategory = "ทั้งหมด";
  let showAll = false;
  let detailItem = null;

  $: activeItems = $items.filter((item) => item.is_active !== false);
  $: filteredItems = activeItems.filter(
    (item) =>
      (activeCategory === "ทั้งหมด" || item.category === activeCategory) &&
      `${item.name} ${item.description}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );
  $: shownItems = showAll ? filteredItems : filteredItems.slice(0, 6);
</script>

<main>
  {#if !$user}
    <section class="mx-auto max-w-2xl px-6 py-20 text-center">
      <h1 class="inline-flex items-center justify-center gap-2.5 text-2xl font-medium tracking-[-0.02em] text-foreground sm:text-3xl">
        <Package size={24} strokeWidth={1.5} class="text-muted-foreground" />
        ระบบยืม-คืนอุปกรณ์ภาควิชา
      </h1>
      <p class="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        เข้าสู่ระบบด้วยบัญชี CS KMITL เพื่อตรวจสอบสถานะอุปกรณ์ และส่งคำขอยืมอุปกรณ์โครงงาน
      </p>
      <div class="mt-6">
        <a href="/login" class="inline-flex h-10 items-center justify-center rounded-lg bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90">
          เข้าสู่ระบบ
        </a>
      </div>
    </section>
  {:else}
    <!-- Catalog Section -->
    <section id="catalog" class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <!-- Section Header -->
      <div class="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 class="text-2xl font-medium tracking-[-0.02em] text-foreground sm:text-3xl">รายการอุปกรณ์</h1>
          <p class="mt-1 text-sm text-muted-foreground">
            เซนเซอร์ บอร์ดไมโครคอนโทรลเลอร์ อุปกรณ์เครือข่าย และชุดทดลองสำหรับนักศึกษา
          </p>
        </div>

        <div class="flex w-full items-center gap-3 sm:w-auto">
          <div class="relative flex flex-1 items-center sm:flex-none">
            <Search size={15} strokeWidth={1.5} class="pointer-events-none absolute left-3 text-muted-foreground" />
            <input
              bind:value={search}
              placeholder="ค้นหาชื่ออุปกรณ์หรือคำอธิบาย"
              aria-label="ค้นหา"
              class="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none sm:h-9 sm:w-64"
            />
          </div>
          <span class="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
            แสดง {filteredItems.length} / {activeItems.length} รายการ
          </span>
        </div>
      </div>

      <!-- Categories hairline bar -->
      <div class="mb-6 flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-border pb-3 sm:flex-wrap sm:overflow-visible">
        {#each categories as category}
          <button
            type="button"
            class="min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors sm:min-h-8 {activeCategory === category
              ? 'bg-foreground text-background'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
            on:click={() => {
              activeCategory = category;
              showAll = false;
            }}
          >
            {category}
          </button>
        {/each}
      </div>

      <!-- Item Grid -->
      {#if $itemsLoading && !$itemsLoaded}
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="กำลังโหลดรายการอุปกรณ์">
          {#each Array(6) as _}
            <div class="overflow-hidden rounded-xl border border-border bg-card">
              <div class="h-48 border-b border-border bg-muted"></div>
              <div class="space-y-3 p-4">
                <div class="h-4 w-2/3 rounded bg-muted"></div>
                <div class="h-3 w-full rounded bg-muted/70"></div>
                <div class="h-8 w-full rounded-lg bg-muted"></div>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {#each shownItems as item (item.id)}
            <ItemCard
              {item}
              selected={$selectedItems.some((selected) => selected.id === item.id)}
              onSelect={toggleItem}
              onOpen={() => (detailItem = item)}
            />
          {/each}
        </div>

        {#if shownItems.length === 0}
          <div class="rounded-xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
            ไม่พบรายการอุปกรณ์ที่ค้นหา
          </div>
        {/if}
      {/if}

      {#if filteredItems.length > 6 && !showAll}
        <div class="mt-8 text-center">
          <Button variant="outline" on:click={() => (showAll = true)}>
            ดูทั้งหมด ({filteredItems.length} รายการ)
          </Button>
        </div>
      {/if}
    </section>
  {/if}
</main>

<!-- Item Detail Modal -->
{#if detailItem}
  <div class="fixed inset-0 z-[60] grid place-items-center p-4">
    <button
      type="button"
      class="absolute inset-0 cursor-default bg-foreground/30"
      aria-label="ปิดรายละเอียดของ"
      on:click={() => (detailItem = null)}
    ></button>
    <div
      class="relative z-10 max-h-[90dvh] w-full max-w-md overflow-hidden overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground"
      role="dialog"
      aria-modal="true"
      aria-label="รายละเอียด {detailItem.name}"
    >
      <img
        src={detailItem.image}
        alt={detailItem.name}
        loading="lazy"
        decoding="async"
        class="max-h-[45vh] w-full border-b border-border bg-muted/60 object-contain p-4 sm:max-h-[60vh]"
      />
      <div class="p-5">
        <p class="text-xs text-muted-foreground">{detailItem.category}</p>
        <h2 class="mt-1 text-lg font-medium tracking-[-0.02em] text-foreground">{detailItem.name}</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
          {detailItem.description}
        </p>
        <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" on:click={() => (detailItem = null)}>ปิด</Button>
          <Button
            disabled={detailItem.available === 0}
            on:click={() => {
              toggleItem(detailItem);
              detailItem = null;
            }}
          >
            เพิ่มในรายการยืม
          </Button>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- Toasts -->
{#if $toastMessage.text}
  <div class="toast {$toastMessage.type === 'error' ? 'error' : ''}">
    {#if $toastMessage.type !== 'error'}
      <CheckCircle2 size={18} strokeWidth={1.5} />
    {/if}
    <div>
      <b>{$toastMessage.type === 'error' ? 'เกิดข้อผิดพลาด' : 'สำเร็จ'}</b>
      <p>{$toastMessage.text}</p>
    </div>
    <button on:click={() => toastMessage.set({ type: '', text: '' })}>×</button>
  </div>
{/if}
