<script>
  import { Package } from '@lucide/svelte';
  export let request;
  export let allItems = [];

  let failedImages = {};

  function resolveItems(req, catalog) {
    const raw = req?.expand?.items || req?.items || req?.itemIds || [];
    if (!Array.isArray(raw)) return [];
    return raw.map((entry) => {
      if (entry && typeof entry === 'object') {
        const fallback = catalog.find((c) => c.id === entry.id);
        const qty = Math.max(1, Number(req?.quantities?.[entry.id]) || 1);
        return {
          id: entry.id,
          name: entry.name || fallback?.name || entry.id,
          category: entry.category || fallback?.category || '',
          image: entry.image || fallback?.image || '',
          qty,
        };
      }
      const found = catalog.find((c) => c.id === entry);
      const qty = Math.max(1, Number(req?.quantities?.[entry]) || 1);
      return {
        id: entry,
        name: found?.name || String(entry),
        category: found?.category || '',
        image: found?.image || '',
        qty,
      };
    });
  }

  $: resolvedItems = resolveItems(request, allItems);
</script>

{#if resolvedItems.length > 0}
  <div>
    <p class="mb-2 text-xs text-muted-foreground">อุปกรณ์ที่ขอยืม (<span class="tabular-nums">{resolvedItems.length}</span> รายการ)</p>
    <ul class="divide-y divide-border/70">
      {#each resolvedItems as item (item.id)}
        <li class="flex items-center justify-between gap-3 py-2">
          <div class="flex min-w-0 items-center gap-3">
            {#if item.image && !failedImages[item.id]}
              <img
                src={item.image}
                alt={item.name}
                class="h-10 w-10 shrink-0 rounded-md bg-muted/60 object-contain p-0.5"
                loading="lazy"
                decoding="async"
                on:error={() => {
                  failedImages = { ...failedImages, [item.id]: true };
                }}
              />
            {:else}
              <div class="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-muted/60 text-muted-foreground">
                <Package size={16} strokeWidth={1.5} />
              </div>
            {/if}
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-foreground" title={item.name}>{item.name}</p>
              {#if item.category}
                <p class="truncate text-xs text-muted-foreground">{item.category}</p>
              {/if}
            </div>
          </div>
          <span class="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">× {item.qty}</span>
        </li>
      {/each}
    </ul>
  </div>
{:else}
  <p class="text-sm text-muted-foreground">ของที่ขอยืม: -</p>
{/if}
