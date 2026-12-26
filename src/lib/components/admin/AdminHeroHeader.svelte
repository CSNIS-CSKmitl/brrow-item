<script>
  import { Clock3, Download, Package, PackageCheck, PackageOpen, Plus } from '@lucide/svelte';

  let {
    activeMainTab = 'requests',
    isRealtime = false,
    canManageItems = false,
    pendingActionCount = 0,
    borrowedRequestsCount = 0,
    overdueBorrowedCount = 0,
    itemsCount = 0,
    filteredRequestsCount = 0,
    returnedRequestsCount = 0,
    onTabChange = () => {},
    onAddItem = () => {},
    onExportCSV = () => {},
    onExportCompletedCSV = () => {},
  } = $props();
</script>

<section class="mb-7 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-xs sm:p-6">
  <div class="flex flex-col justify-between gap-4 md:flex-row md:items-center">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <p class="eyebrow"><PackageOpen size={14} /> ADMIN WORKSPACE</p>
        {#if isRealtime}
          <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            Realtime
          </span>
        {/if}
      </div>
      <h1 class="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">แผงควบคุมผู้ดูแลระบบ</h1>
      <p class="mt-1 text-sm text-muted-foreground">
        จัดการคำขอยืม–คืน นัดรับอุปกรณ์ ณ อาคารพระจอมเกล้า ห้อง 713 และคลังอุปกรณ์ทั้งหมดในที่เดียว
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      {#if activeMainTab === 'items' && canManageItems}
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm hover:brightness-110 active:scale-[0.97] transition"
          onclick={onAddItem}
        >
          <Plus size={16} />
          <span>เพิ่มอุปกรณ์ใหม่</span>
        </button>
      {/if}
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-4 py-2.5 text-sm font-semibold text-foreground shadow-2xs hover:bg-muted active:scale-[0.97] transition"
        onclick={onExportCSV}
        title="ส่งออกข้อมูลหน้าปัจจุบันเป็นไฟล์ CSV (รองรับภาษาไทยใน Excel)"
      >
        <Download size={16} class="text-info" />
        <span>
          {activeMainTab === 'requests' ? `Export คำขอยืม (${filteredRequestsCount})` : `Export รายการของ (${itemsCount})`}
        </span>
      </button>
      {#if activeMainTab === 'requests'}
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 shadow-2xs hover:bg-teal-100 active:scale-[0.97] transition"
          onclick={onExportCompletedCSV}
          title="ส่งออกรายการที่จบ Flow (คืนแล้ว) เป็นไฟล์ CSV"
        >
          <Download size={16} class="text-teal-700" />
          <span>ประวัติคำขอ ({returnedRequestsCount})</span>
        </button>
      {/if}
    </div>
  </div>

  <!-- Main Segmented Navigation Tabs -->
  <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
    <div class="flex w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1 sm:inline-flex sm:w-auto">
      <button
        type="button"
        class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold transition-all active:scale-[0.98] sm:px-4 {activeMainTab === 'requests' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
        onclick={() => onTabChange('requests')}
      >
        <Clock3 size={16} class={activeMainTab === 'requests' ? 'text-primary' : ''} />
        <span>คำขอยืมและอนุมัติ</span>
        {#if pendingActionCount > 0}
          <span class="rounded-full px-2 py-0.5 text-[11px] font-bold {activeMainTab === 'requests' ? 'bg-primary text-primary-foreground' : 'bg-card text-primary'}">
            {pendingActionCount}
          </span>
        {/if}
      </button>

      <a
        href="/admin/borrowed"
        class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold text-muted-foreground transition-all hover:bg-card/70 hover:text-foreground active:scale-[0.98] sm:px-4"
      >
        <PackageCheck size={16} class="text-emerald-600" />
        <span>กำลังยืมอยู่ / รอรับคืน</span>
        {#if borrowedRequestsCount > 0}
          <span class="rounded-full px-2 py-0.5 text-[11px] font-bold font-mono tabular-nums {overdueBorrowedCount > 0 ? 'bg-destructive/15 text-destructive' : 'bg-emerald-100 text-emerald-800'}">
            {borrowedRequestsCount}
          </span>
        {/if}
      </a>

      {#if canManageItems}
        <button
          type="button"
          class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold transition-all active:scale-[0.98] sm:px-4 {activeMainTab === 'items' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          onclick={() => onTabChange('items')}
        >
          <Package size={16} class={activeMainTab === 'items' ? 'text-primary' : ''} />
          <span>จัดการของยืม</span>
          <span class="rounded-full px-2 py-0.5 text-[11px] font-bold {activeMainTab === 'items' ? 'bg-primary/15 text-primary' : 'bg-card text-muted-foreground'}">
            {itemsCount}
          </span>
        </button>
      {/if}
    </div>
  </div>
</section>
