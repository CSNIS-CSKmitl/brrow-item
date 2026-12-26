<script>
  let {
    trend = [],
    trendTotal = 0,
    maxTrend = 1,
    rangeLabel = 'ทั้งหมด',
  } = $props();
</script>

<div class="min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-5">
  <div class="flex items-center justify-between">
    <div>
      <h3 class="text-sm font-bold text-foreground">แนวโน้มคำขอ</h3>
      <p class="text-xs text-muted-foreground">
        {trendTotal} คำขอในช่วง {rangeLabel}
      </p>
    </div>
    <span class="rounded-lg bg-secondary px-2.5 py-1 text-xs font-bold text-info">
      {trendTotal}
    </span>
  </div>
  {#if trendTotal === 0}
    <div class="mt-4 grid h-40 place-items-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
      ยังไม่มีคำขอในช่วงเวลานี้
    </div>
  {:else}
    <div class="mt-5 flex h-44 items-end gap-1.5 overflow-x-auto">
      {#each trend as bucket (bucket.key)}
        <div class="group flex min-w-[26px] flex-1 flex-col items-center gap-1">
          <span class="text-[10px] font-bold text-muted-foreground">{bucket.count || ''}</span>
          <div class="flex h-32 w-full items-end rounded-t-md bg-muted">
            <div
              class="w-full rounded-t-md bg-primary transition group-hover:opacity-85"
              style="height: {Math.max(bucket.count ? 8 : 2, (bucket.count / maxTrend) * 100)}%"
              title="{bucket.label}: {bucket.count} คำขอ"
            ></div>
          </div>
          <span class="max-w-full truncate text-[10px] text-muted-foreground" title={bucket.label}>
            {bucket.label}
          </span>
        </div>
      {/each}
    </div>
  {/if}
</div>
