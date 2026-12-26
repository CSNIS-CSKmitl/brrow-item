<script>
  import { onMount, onDestroy } from 'svelte';
  import { page } from '$app/state';
  import { slide } from 'svelte/transition';
  import {
    AlertTriangle,
    ArrowLeft,
    Download,
    PackageCheck,
    RefreshCw,
    Search,
    X,
  } from '@lucide/svelte';
  import {
    AdminRequestsQueue,
    AdminReturnConfirmModal,
  } from '#lib/components/admin';
  import { items, toastMessage, loadItems } from '../../../lib/stores.js';
  import {
    getLoanRequests,
    markLoanReturned,
    pb,
  } from '../../../lib/pocketbase.js';
  import { extractErrorMessage } from '../../../lib/error.js';
  import {
    exportRequestsToCSV,
    exportSingleRequestToCSV,
  } from '../../../lib/csv.js';
  import {
    isActivelyBorrowed,
    isRequestOverdue,
    parseDueDate,
  } from '../../../lib/admin-stats.js';
  import {
    getAdminDashboardState,
    updateAdminDashboardState,
  } from '../../../lib/admin-dashboard-state.js';

  const initialDashboard = getAdminDashboardState();
  let requests = $state(initialDashboard.requests);
  let loading = $state(!initialDashboard.loaded);
  let hasLoadedRequests = $state(initialDashboard.loaded);
  let loadError = $state('');
  let isRealtime = $state(false);

  // Filter: 'all' | 'overdue'
  let activeFilter = $state(
    page.url.searchParams.get('filter') === 'overdue' ? 'overdue' : 'all',
  );
  let searchQuery = $state('');

  // Return modal state
  let returningId = $state('');
  let returnError = $state('');
  let confirmReturnRequest = $state(null);

  let unsubRequests = null;

  async function loadRequests() {
    const result = await getLoanRequests();
    requests = result;
    hasLoadedRequests = true;
    updateAdminDashboardState(requests, new Date().toISOString());
    return result;
  }

  async function refreshData() {
    loading = true;
    loadError = '';
    const [reqOutcome, itemsOutcome] = await Promise.allSettled([
      loadRequests(),
      loadItems(),
    ]);
    if (
      reqOutcome.status === 'rejected' &&
      itemsOutcome.status === 'rejected' &&
      !hasLoadedRequests
    ) {
      loadError = 'ไม่สามารถโหลดรายการที่กำลังยืมอยู่ได้ กรุณาลองใหม่อีกครั้ง';
    }
    loading = false;
  }

  onMount(async () => {
    await refreshData();
    try {
      unsubRequests = await pb.collection('loan_requests').subscribe('*', async () => {
        try {
          await loadRequests();
          loadError = '';
        } catch (err) {
          console.warn('[admin/borrowed] realtime reload failed:', err);
        }
      });
      isRealtime = true;
    } catch (err) {
      console.warn('[admin/borrowed] realtime subscribe failed:', err);
      isRealtime = false;
    }
  });

  onDestroy(() => {
    if (unsubRequests) unsubRequests();
  });

  let borrowedRequests = $derived.by(() => {
    const list = requests.filter((r) => isActivelyBorrowed(r));
    return list.sort((a, b) => {
      const aOverdue = isRequestOverdue(a) ? 0 : 1;
      const bOverdue = isRequestOverdue(b) ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      const aDue = parseDueDate(a.dueDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bDue = parseDueDate(b.dueDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    });
  });

  let overdueRequests = $derived(
    borrowedRequests.filter((r) => isRequestOverdue(r)),
  );

  let displayedRequests = $derived.by(() => {
    const base =
      activeFilter === 'overdue' ? overdueRequests : borrowedRequests;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((req) => {
      const name = String(req.borrowerName || '').toLowerCase();
      const email = String(req.email || '').toLowerCase();
      const tags = String(req.asset_tags || req.adminComment || '').toLowerCase();
      const note = String(req.note || '').toLowerCase();
      const itemNames = (req.expand?.items || [])
        .map((it) => String(it?.name || '').toLowerCase())
        .join(' ');
      return (
        name.includes(q) ||
        email.includes(q) ||
        tags.includes(q) ||
        note.includes(q) ||
        itemNames.includes(q)
      );
    });
  });

  async function handleReturnLoan(request) {
    if (returningId || request.status !== 'approved') return;
    returnError = '';
    returningId = request.id;
    try {
      await markLoanReturned(request.id);
      await loadRequests();
      confirmReturnRequest = null;
      toastMessage.set({
        type: 'success',
        text: 'บันทึกการรับคืนอุปกรณ์เรียบร้อยแล้ว',
      });
    } catch (error) {
      returnError = extractErrorMessage(error, 'บันทึกการคืนของไม่สำเร็จ');
    } finally {
      returningId = '';
    }
  }

  function exportBorrowedCSV() {
    exportRequestsToCSV(
      displayedRequests,
      $items,
      `admin_borrowed_${activeFilter}.csv`,
    );
  }
</script>

<svelte:head>
  <title>รายการกำลังยืมอยู่ (รอรับคืน) — Borrowly Admin</title>
</svelte:head>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && confirmReturnRequest) {
      confirmReturnRequest = null;
      returnError = '';
    }
  }}
/>

<main class="mx-auto max-w-7xl px-4 py-6 sm:px-5 sm:py-8 lg:px-8 animate-fade-in-up">
  <section class="mb-7 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-xs sm:p-6">
    <div class="flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <a
            href="/admin"
            class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition"
          >
            <ArrowLeft size={13} />
            กลับแผงควบคุมแอดมิน
          </a>
          {#if isRealtime}
            <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Realtime
            </span>
          {/if}
        </div>
        <h1 class="mt-2.5 flex items-center gap-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          <PackageCheck size={26} class="text-emerald-600 shrink-0" />
          <span>รายการที่กำลังยืมอยู่ (รอรับคืน)</span>
        </h1>
        <p class="mt-1 text-sm text-muted-foreground">
          แสดงเฉพาะคำขอที่ผู้ยืมรับอุปกรณ์เรียบร้อยแล้วและอยู่ระหว่างใช้งาน เรียงรายการที่เกินกำหนดคืนและใกล้ครบกำหนดไว้ด้านบน
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 text-sm font-semibold text-foreground shadow-2xs hover:bg-muted active:scale-[0.97] transition"
          onclick={refreshData}
          disabled={loading}
        >
          <RefreshCw size={15} class={loading ? 'animate-spin' : ''} />
          <span>รีเฟรช</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-4 py-2.5 text-sm font-semibold text-foreground shadow-2xs hover:bg-muted active:scale-[0.97] transition"
          onclick={exportBorrowedCSV}
          disabled={displayedRequests.length === 0}
        >
          <Download size={16} class="text-info" />
          <span>Export CSV ({displayedRequests.length})</span>
        </button>
      </div>
    </div>

    <!-- Filters & Search -->
    <div class="mt-5 flex flex-col justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
      <div class="inline-flex max-w-full gap-1 self-start overflow-x-auto rounded-xl bg-muted p-1">
        <button
          type="button"
          class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold transition-all {activeFilter === 'all' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          onclick={() => (activeFilter = 'all')}
        >
          <PackageCheck size={15} class={activeFilter === 'all' ? 'text-emerald-600' : ''} />
          <span>กำลังยืมทั้งหมด</span>
          <span class="rounded-full px-2 py-0.5 text-[11px] font-bold font-mono tabular-nums {activeFilter === 'all' ? 'bg-emerald-100 text-emerald-800' : 'bg-card text-muted-foreground'}">
            {borrowedRequests.length}
          </span>
        </button>
        <button
          type="button"
          class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold transition-all {activeFilter === 'overdue' ? 'bg-card text-destructive shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          onclick={() => (activeFilter = 'overdue')}
        >
          <AlertTriangle size={15} class={overdueRequests.length > 0 ? 'text-destructive' : ''} />
          <span>เกินกำหนดคืน</span>
          <span class="rounded-full px-2 py-0.5 text-[11px] font-bold font-mono tabular-nums {overdueRequests.length > 0 ? 'bg-destructive/15 text-destructive' : 'bg-card text-muted-foreground'}">
            {overdueRequests.length}
          </span>
        </button>
      </div>

      <div class="relative w-full sm:w-80">
        <Search size={15} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          bind:value={searchQuery}
          placeholder="ค้นหาชื่อผู้ยืม, อีเมล, อุปกรณ์, MAC..."
          class="w-full rounded-xl border border-input bg-background py-2 pl-9 pr-8 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
        />
        {#if searchQuery}
          <button
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="ล้างคำค้นหา"
            onclick={() => (searchQuery = '')}
          >
            <X size={14} />
          </button>
        {/if}
      </div>
    </div>
  </section>

  {#if loadError}
    <div transition:slide={{ duration: 180 }} class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
      {loadError}
    </div>
  {/if}

  {#if returnError}
    <div transition:slide={{ duration: 180 }} class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
      {returnError}
    </div>
  {/if}

  <AdminRequestsQueue
    requests={displayedRequests}
    allItems={$items}
    rangeRequestsCount={borrowedRequests.length}
    returnedRequestsCount={0}
    requestFilter={activeFilter === 'overdue' ? 'overdue' : 'approved'}
    {hasLoadedRequests}
    statsLoading={loading}
    {returningId}
    onSelectFilter={() => {
      activeFilter = 'all';
      searchQuery = '';
    }}
    onExportSingle={(request) => exportSingleRequestToCSV(request, $items)}
    onReloadRequests={async () => {
      await loadRequests();
    }}
    onRequestReturn={(request) => (confirmReturnRequest = request)}
  />
</main>

<AdminReturnConfirmModal
  request={confirmReturnRequest}
  {returningId}
  {returnError}
  onCancel={() => {
    confirmReturnRequest = null;
    returnError = '';
  }}
  onConfirm={handleReturnLoan}
/>
