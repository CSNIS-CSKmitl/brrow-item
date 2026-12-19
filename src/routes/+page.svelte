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

  $: filteredItems = $items.filter(
    (item) =>
      item.is_active !== false &&
      (activeCategory === "ทั้งหมด" || item.category === activeCategory) &&
      `${item.name} ${item.description}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );
  $: shownItems = showAll ? filteredItems : filteredItems.slice(0, 6);
</script>

<main>
  {#if !$user}
    <section class="mx-auto max-w-4xl px-6 py-20 text-center">
      <div class="mx-auto mb-4 grid size-12 place-items-center rounded-xl border border-border bg-card text-primary">
        <Package size={22} strokeWidth={1.5} />
      </div>
      <h1 class="text-2xl font-semibold tracking-tight text-foreground">ระบบยืม-คืนอุปกรณ์ภาควิชา</h1>
      <p class="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
        กรุณาเข้าสู่ระบบด้วยบัญชี CS KMITL เพื่อตรวจสอบสถานะอุปกรณ์ และส่งคำขอยืมอุปกรณ์โครงงาน
      </p>
      <div class="mt-6">
        <a href="/login" class="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90">
          เข้าสู่ระบบ
        </a>
      </div>
    </section>
  {:else}
    <!-- Catalog Section -->
    <section id="catalog" class="mx-auto max-w-7xl px-6 py-10">
      <!-- Section Header -->
      <div class="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p class="font-mono text-xs text-primary">คลังอุปกรณ์และครุภัณฑ์ภาควิชา</p>
          <h1 class="mt-1 text-2xl font-semibold tracking-tight text-foreground">รายการอุปกรณ์ทั้งหมด</h1>
          <p class="mt-1 text-xs text-muted-foreground">
            เซนเซอร์, บอร์ดไมโครคอนโทรลเลอร์, อุปกรณ์เครือข่าย และชุดทดลองสำหรับนักศึกษา
          </p>
        </div>

        <div class="flex items-center gap-3">
          <div class="relative flex items-center">
            <Search size={15} strokeWidth={1.5} class="pointer-events-none absolute left-3 text-muted-foreground" />
            <input
              bind:value={search}
              placeholder="ค้นหาชื่ออุปกรณ์หรือคำอธิบาย…"
              aria-label="ค้นหา"
              class="h-9 w-64 rounded-lg border border-border bg-card pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
            />
          </div>
          <span class="font-mono text-xs text-muted-foreground">
            {filteredItems.length} ชิ้น
          </span>
        </div>
      </div>

      <!-- Categories segmented buttons -->
      <div class="mb-6 flex flex-wrap items-center gap-1.5 border-b border-border/80 pb-3">
        {#each categories as category}
          <button
            type="button"
            class="h-8 rounded-lg px-3 text-xs font-medium transition-colors {activeCategory === category
              ? 'bg-foreground text-background'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted'}"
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
        <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="กำลังโหลดรายการอุปกรณ์">
          {#each Array(6) as _}
            <div class="overflow-hidden rounded-xl border border-border bg-card">
              <div class="h-48 animate-pulse bg-muted"></div>
              <div class="space-y-3 p-4">
                <div class="h-4 w-2/3 animate-pulse rounded bg-muted"></div>
                <div class="h-3 w-full animate-pulse rounded bg-muted/70"></div>
                <div class="h-9 w-full animate-pulse rounded-lg bg-muted"></div>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
          <div class="rounded-xl border border-dashed border-border py-16 text-center text-xs text-muted-foreground">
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
      class="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl"
      role="dialog"
      aria-modal="true"
      aria-label="รายละเอียด {detailItem.name}"
    >
      <img
        src={detailItem.image}
        alt={detailItem.name}
        loading="lazy"
        decoding="async"
        class="max-h-[60vh] w-full bg-muted object-contain p-3"
      />
      <div class="p-5">
        <span class="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-primary">
          {detailItem.category}
        </span>
        <h2 class="mt-2 text-base font-semibold text-foreground">{detailItem.name}</h2>
        <p class="mt-2 text-xs leading-5 text-muted-foreground">
          {detailItem.description}
        </p>
        <div class="mt-5 flex gap-2">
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
