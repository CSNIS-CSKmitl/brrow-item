<script>
  import { MapPin, Plus, Check, Package } from '@lucide/svelte';
  import { Button } from '#lib/components/ui';
  import { canAdmin } from '../../stores.js';
  export let item;
  export let selected = false;
  export let onSelect = () => {};
  export let onOpen = () => {};

  let imgLoaded = false;
  let imgError = false;
  let imgEl = null;

  $: if (item?.image) {
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      imgLoaded = true;
      imgError = false;
    }
  }

  $: displayAvailable = Math.max(0, Number(item?.available) || 0);
  $: displayTotal = Math.max(0, Number(item?.total) || 0, displayAvailable);
</script>

<article class="flex flex-col justify-between overflow-hidden rounded-xl border bg-card text-card-foreground transition-colors duration-150 {selected ? 'border-accent' : 'border-border hover:border-foreground/20'}">
  <button class="block w-full text-left" on:click={onOpen} aria-label="ดูรายละเอียด {item.name}">
    <div class="relative h-48 overflow-hidden border-b border-border bg-muted/60">
      {#if item?.image && !imgError}
        {#if !imgLoaded}
          <div class="absolute inset-0 bg-muted"></div>
        {/if}
        <img
          bind:this={imgEl}
          src={item.image}
          alt={item.name}
          loading="lazy"
          decoding="async"
          on:load={() => { imgLoaded = true; }}
          on:error={() => { imgError = true; imgLoaded = true; }}
          class="h-full w-full object-contain p-3 transition-opacity duration-150 {imgLoaded ? 'opacity-100' : 'opacity-0'}"
        />
      {:else}
        <div class="grid h-full w-full place-items-center text-muted-foreground/50">
          <Package size={32} strokeWidth={1.5} />
        </div>
      {/if}
      {#if selected}
        <span class="absolute right-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Check size={13} strokeWidth={2} />
        </span>
      {/if}
      {#if displayAvailable === 0}
        <div class="absolute inset-0 flex items-center justify-center bg-background/70">
          <span class="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground">
            ถูกยืมหมดแล้ว
          </span>
        </div>
      {/if}
    </div>
  </button>
  <div class="flex flex-1 flex-col justify-between p-4">
    <div>
      <div class="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span class="truncate">{item.category}</span>
        <span class="inline-flex shrink-0 items-center gap-1.5 font-mono tabular-nums {displayAvailable > 0 ? 'text-foreground' : 'text-muted-foreground'}">
          <span class="h-1.5 w-1.5 rounded-full {displayAvailable > 0 ? 'bg-success' : 'bg-muted-foreground/50'}"></span>
          {#if $canAdmin}
            {displayAvailable}/{displayTotal} ว่าง
          {:else}
            {displayAvailable > 0 ? 'พร้อมให้ยืม' : 'ไม่ว่าง'}
          {/if}
        </span>
      </div>
      <h3 class="mt-1.5 text-sm font-medium leading-snug tracking-[-0.01em] text-foreground">{item.name}</h3>
      <p class="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
    </div>

    <div class="mt-4 space-y-3 border-t border-border pt-3">
      <div class="flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin size={13} strokeWidth={1.5} class="shrink-0" />
        <span class="truncate">{item.location || '-'}</span>
      </div>
      <Button
        variant={selected ? 'selected' : displayAvailable === 0 ? 'disabled' : 'outline'}
        size="sm"
        disabled={displayAvailable === 0}
        on:click={() => onSelect(item)}
      >
        {#key selected}
          {#if selected}
            <Check size={14} strokeWidth={1.75} />
            <span>เพิ่มแล้วในรายการ</span>
          {:else}
            <Plus size={14} strokeWidth={1.5} />
            <span>เพิ่มในรายการยืม</span>
          {/if}
        {/key}
      </Button>
    </div>
  </div>
</article>
