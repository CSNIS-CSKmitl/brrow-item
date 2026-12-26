<script>
  import { onDestroy } from "svelte";
  import { fade, scale } from "svelte/transition";
  import { Search, X, SlidersHorizontal, PackageOpen } from "@lucide/svelte";
  import { ItemCard } from "#lib/components/loans";
  import { Button } from "#lib/components/ui";
  import { items, itemsLoaded, itemsLoading, selectedItems, toggleItem } from "../../lib/stores.js";

  const PAGE_SIZE = 12;

  let detailItem = null;
  let searchQuery = "";
  let selectedCategory = "all";
  let onlyAvailable = false;
  let visibleCount = PAGE_SIZE;
  let observer = null;

  $: activeItems = $items.filter((item) => item.is_active !== false);

  $: categories = Array.from(
    new Set(activeItems.map((item) => String(item.category || "").trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "th"));

  $: filteredItems = activeItems.filter((item) => {
    if (selectedCategory !== "all" && String(item.category || "").trim() !== selectedCategory) {
      return false;
    }
    if (onlyAvailable && (Number(item.available) || 0) <= 0) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(item.name || "").toLowerCase().includes(q) ||
      String(item.category || "").toLowerCase().includes(q) ||
      String(item.description || "").toLowerCase().includes(q) ||
      String(item.location || "").toLowerCase().includes(q)
    );
  });

  // Reset pagination when search or filters change
  $: {
    searchQuery;
    selectedCategory;
    onlyAvailable;
    visibleCount = PAGE_SIZE;
  }

  $: visibleItems = filteredItems.slice(0, visibleCount);
  $: hasMore = visibleCount < filteredItems.length;

  function loadMore() {
    if (visibleCount < filteredItems.length) {
      visibleCount = Math.min(filteredItems.length, visibleCount + PAGE_SIZE);
    }
  }

  function observeSentinel(node) {
    if (typeof IntersectionObserver === "undefined") return;
    if (observer) observer.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(node);
    return {
      destroy() {
        observer?.disconnect();
      },
    };
  }

  function clearFilters() {
    searchQuery = "";
    selectedCategory = "all";
    onlyAvailable = false;
  }

  onDestroy(() => {
    observer?.disconnect();
  });
</script>

<svelte:window
  on:keydown={(e) => {
    if (e.key === "Escape" && detailItem) detailItem = null;
  }}
/>

<main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
  <!-- Header + Search & Category Filters -->
  <div class="mb-6 space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-medium tracking-[-0.02em] text-foreground sm:text-3xl">แคตตาล็อก</h1>
        <p class="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
          แสดง {filteredItems.length} / {activeItems.length} รายการ
        </p>
      </div>

      <!-- Search Input -->
      <div class="relative w-full sm:w-80 md:w-96">
        <Search size={15} strokeWidth={1.5} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          bind:value={searchQuery}
          placeholder="ค้นหาชื่ออุปกรณ์ หมวดหมู่ หรือห้อง"
          aria-label="ค้นหาอุปกรณ์ในแคตตาล็อก"
          class="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none sm:h-9"
        />
        {#if searchQuery}
          <button
            type="button"
            class="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="ล้างคำค้นหา"
            on:click={() => (searchQuery = "")}
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        {/if}
      </div>
    </div>

    <!-- Category Filters & Availability Toggle (hairline divider, no box wrapper) -->
    <div class="flex flex-col gap-2.5 border-b border-border pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div class="flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
        <button
          type="button"
          class="min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-8 {selectedCategory === 'all'
            ? 'bg-foreground text-background'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
          on:click={() => (selectedCategory = "all")}
        >
          ทั้งหมด (<span class="tabular-nums">{activeItems.length}</span>)
        </button>
        {#each categories as cat}
          <button
            type="button"
            class="min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-8 {selectedCategory === cat
              ? 'bg-foreground text-background'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
            on:click={() => (selectedCategory = cat)}
          >
            {cat}
          </button>
        {/each}
      </div>

      <button
        type="button"
        class="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-8 sm:self-auto {onlyAvailable
          ? 'border-foreground bg-foreground text-background'
          : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'}"
        on:click={() => (onlyAvailable = !onlyAvailable)}
      >
        <SlidersHorizontal size={13} strokeWidth={1.5} />
        เฉพาะพร้อมให้ยืม
      </button>
    </div>
  </div>

  <!-- Initial Loading Skeletons -->
  {#if $itemsLoading && !$itemsLoaded}
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="กำลังโหลดรายการของ">
      {#each Array(6) as _}
        <div class="overflow-hidden rounded-xl border border-border bg-card">
          <div class="h-48 border-b border-border bg-muted"></div>
          <div class="space-y-3 p-4">
            <div class="h-4 w-2/3 rounded bg-muted"></div>
            <div class="h-3 w-full rounded bg-muted/70"></div>
            <div class="flex justify-between pt-1">
              <div class="h-3 w-16 rounded bg-muted"></div>
              <div class="h-3 w-14 rounded bg-muted"></div>
            </div>
            <div class="h-8 w-full rounded-lg bg-muted"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if filteredItems.length === 0}
    <div class="rounded-xl border border-dashed border-border bg-card py-16 text-center text-muted-foreground">
      <p class="inline-flex items-center gap-2 text-sm font-medium text-foreground">
        <PackageOpen size={18} strokeWidth={1.5} class="text-muted-foreground" />
        {searchQuery.trim() || selectedCategory !== "all" || onlyAvailable
          ? "ไม่พบอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา"
          : "ยังไม่มีของให้ยืมในระบบ"}
      </p>
      {#if searchQuery.trim() || selectedCategory !== "all" || onlyAvailable}
        <div>
          <button
            type="button"
            class="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            on:click={clearFilters}
          >
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      {/if}
    </div>
  {:else}
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each visibleItems as item (item.id)}
        <ItemCard
          {item}
          selected={$selectedItems.some((selected) => selected.id === item.id)}
          onSelect={toggleItem}
          onOpen={() => (detailItem = item)}
        />
      {/each}
    </div>

    <!-- Lazy-loading sentinel + Skeleton placeholders when more items remain -->
    {#if hasMore}
      <div use:observeSentinel class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {#each Array(3) as _}
          <div class="overflow-hidden rounded-xl border border-border bg-card opacity-75">
            <div class="h-48 border-b border-border bg-muted"></div>
            <div class="space-y-3 p-4">
              <div class="h-4 w-2/3 rounded bg-muted"></div>
              <div class="h-3 w-4/5 rounded bg-muted/70"></div>
              <div class="h-8 w-full rounded-lg bg-muted"></div>
            </div>
          </div>
        {/each}
      </div>
      <div class="mt-6 text-center">
        <button
          type="button"
          class="rounded-lg border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
          on:click={loadMore}
        >
          โหลดเพิ่ม (<span class="tabular-nums">{filteredItems.length - visibleCount}</span> รายการที่เหลือ)
        </button>
      </div>
    {/if}
  {/if}
</main>

{#if detailItem}
  <div
    role="dialog"
    aria-modal="true"
    aria-label="รายละเอียด {detailItem.name}"
    class="fixed inset-0 z-[80] grid place-items-center p-4"
  >
    <button
      type="button"
      transition:fade={{ duration: 150 }}
      class="fixed inset-0 cursor-default bg-foreground/30"
      aria-label="ปิดรายละเอียดของ"
      on:click={() => (detailItem = null)}
    ></button>
    <div
      transition:scale={{ start: 0.96, duration: 150 }}
      class="relative z-10 max-h-[90dvh] w-full max-w-md overflow-hidden overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground"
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
          {detailItem.description || "ไม่มีรายละเอียดเพิ่มเติม"}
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
