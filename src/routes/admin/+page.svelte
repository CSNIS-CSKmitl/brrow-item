<script>
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { slide } from 'svelte/transition';
  import {
    AdminStats,
    AdminHeroHeader,
    AdminRequestsQueue,
    AdminItemsManager,
    AdminItemModal,
    AdminReturnConfirmModal,
  } from '#lib/components/admin';
  import { items, user, toastMessage, loadItems } from '../../lib/stores.js';
  import {
    createItem,
    updateItem,
    deleteItem,
    getLoanRequests,
    updateLoanStatus,
    markLoanReturned,
    getUserType,
    isAdmin,
    pb,
  } from '../../lib/pocketbase.js';
  import { extractErrorMessage } from '../../lib/error.js';
  import { exportRequestsToCSV, exportSingleRequestToCSV, exportItemsToCSV } from '../../lib/csv.js';
  import {
    computeAdminStats,
    filterRequestsByTimeRange,
    filterRequestsByDrilldown,
    isAwaitingPickup,
    isActivelyBorrowed,
    isPreAdminStage,
    isRequestOverdue,
  } from '../../lib/admin-stats.js';
  import { getAdminDashboardState, updateAdminDashboardState } from '../../lib/admin-dashboard-state.js';

  // Main Tab: 'requests' | 'items'
  let activeMainTab = $state('requests');

  const initialDashboard = getAdminDashboardState();
  let requests = $state(initialDashboard.requests);
  let requestFilter = $state('all');
  let selectedRange = $state('all');

  // Stats Loading / Error / Freshness state
  let statsLoading = $state(!initialDashboard.loaded);
  let statsError = $state('');
  let lastUpdated = $state(initialDashboard.lastUpdated);
  let isRealtime = $state(false);
  let hasLoadedRequests = $state(initialDashboard.loaded);

  // Approve state with text
  let approvingId = $state('');
  let approveComment = $state('');
  let approveError = $state('');

  // Reject state with text
  let rejectingId = $state('');
  let rejectComment = $state('');
  let rejectError = $state('');

  // Return state
  let returningId = $state('');
  let returnError = $state('');
  let confirmReturnRequest = $state(null);

  // Items Management State
  const emptyForm = () => ({
    name: '',
    category: 'อุปกรณ์ไอที',
    description: '',
    image: '',
    available: 1,
    total: 1,
    location: '713',
    is_active: true,
  });
  let form = $state(emptyForm());
  let itemError = $state('');
  let itemSuccess = $state('');
  let editingItemId = $state('');
  let showItemModal = $state(false);
  let itemSearch = $state('');
  let saving = $state(false);
  let deletingId = $state('');
  let itemFilter = $state('all');

  let unsubRequests = null;

  async function loadRequests() {
    const result = await getLoanRequests();
    requests = result;
    hasLoadedRequests = true;
    lastUpdated = new Date().toISOString();
    updateAdminDashboardState(requests, lastUpdated);
    return result;
  }

  async function refreshDashboardData() {
    statsLoading = true;
    statsError = '';
    const [reqOutcome, itemsOutcome] = await Promise.allSettled([
      loadRequests(),
      loadItems(),
    ]);
    const requestsOk = reqOutcome.status === 'fulfilled';
    const itemsOk = itemsOutcome.status === 'fulfilled';

    if (!requestsOk && !itemsOk && !hasLoadedRequests) {
      statsError = 'ไม่สามารถโหลดข้อมูลสถิติและรายการคำขอได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่';
    } else {
      lastUpdated = new Date().toISOString();
    }
    statsLoading = false;
  }

  onMount(async () => {
    await refreshDashboardData();
    try {
      unsubRequests = await pb.collection('loan_requests').subscribe('*', async () => {
        try {
          await loadRequests();
          lastUpdated = new Date().toISOString();
          statsError = '';
        } catch (err) {
          console.warn('[admin] realtime reload failed:', err);
        }
      });
      isRealtime = true;
    } catch (err) {
      console.warn('[admin] realtime subscribe failed:', err);
      isRealtime = false;
    }
  });

  onDestroy(() => {
    if (unsubRequests) unsubRequests();
  });

  let canManageItems = $derived(isAdmin($user) || getUserType($user) === 'superadmin');
  let rangeRequests = $derived(filterRequestsByTimeRange(requests, selectedRange));
  let pendingRequests = $derived(rangeRequests.filter((r) => r.status === 'pending_caretaker'));
  let pendingPickupRequests = $derived(rangeRequests.filter((r) => isAwaitingPickup(r)));
  let borrowedRequests = $derived(rangeRequests.filter((r) => isActivelyBorrowed(r)));
  let overdueBorrowedCount = $derived(borrowedRequests.filter((r) => isRequestOverdue(r)).length);
  let returnedRequests = $derived(rangeRequests.filter((r) => r.status === 'returned'));

  let activeStats = $derived(
    computeAdminStats({
      items: $items,
      requests,
      range: selectedRange,
    }),
  );

  let filteredRequests = $derived(
    filterRequestsByDrilldown(rangeRequests, requestFilter).filter(
      (r) =>
        r.status !== 'returned' &&
        !isActivelyBorrowed(r) &&
        !isPreAdminStage(r),
    ),
  );
  let adminQueueTotalCount = $derived(
    rangeRequests.filter(
      (r) =>
        r.status !== 'returned' &&
        !isActivelyBorrowed(r) &&
        !isPreAdminStage(r),
    ).length,
  );

  let displayedItems = $derived(
    $items.filter((item) => {
      if (itemFilter === 'active' && item.is_active === false) return false;
      if (itemFilter === 'archived' && item.is_active !== false) return false;
      const q = itemSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q) ||
        String(item.location || '').toLowerCase().includes(q)
      );
    }),
  );

  function handleRangeChange(nextRange) {
    selectedRange = nextRange;
  }

  function handleDrilldown(filterKey) {
    if (filterKey === 'approved') {
      void goto('/admin/borrowed');
      return;
    }
    if (filterKey === 'overdue') {
      void goto('/admin/borrowed?filter=overdue');
      return;
    }
    activeMainTab = 'requests';
    requestFilter = filterKey;
  }

  // Approve flow
  function startApprove(request) {
    approvingId = request.id;
    rejectingId = '';
    approveComment = '';
    approveError = '';
  }

  function cancelApprove() {
    approvingId = '';
    approveComment = '';
    approveError = '';
  }

  async function confirmApprove(request) {
    approveError = '';
    try {
      await updateLoanStatus(request.id, 'approved', approveComment);
      await loadRequests();
      lastUpdated = new Date().toISOString();
      cancelApprove();
    } catch (error) {
      approveError = extractErrorMessage(error, 'บันทึกการอนุมัติไม่สำเร็จ');
    }
  }

  // Return flow
  async function handleReturnLoan(request) {
    if (returningId || request.status !== 'approved') return;
    returnError = '';
    returningId = request.id;
    try {
      await markLoanReturned(request.id);
      await loadRequests();
      lastUpdated = new Date().toISOString();
      confirmReturnRequest = null;
      toastMessage.set({ type: 'success', text: 'บันทึกการรับคืนอุปกรณ์เรียบร้อยแล้ว' });
    } catch (error) {
      returnError = extractErrorMessage(error, 'บันทึกการคืนของไม่สำเร็จ');
    } finally {
      returningId = '';
    }
  }

  // Reject flow (ของหมด)
  function startReject(request) {
    rejectingId = request.id;
    approvingId = '';
    rejectComment = 'ของหมด';
    rejectError = '';
  }

  function cancelReject() {
    rejectingId = '';
    rejectComment = '';
    rejectError = '';
  }

  async function confirmReject(request) {
    const reason = rejectComment.trim() || 'ของหมด';
    rejectError = '';
    try {
      await updateLoanStatus(request.id, 'rejected', reason);
      await loadRequests();
      lastUpdated = new Date().toISOString();
      cancelReject();
    } catch (error) {
      rejectError = extractErrorMessage(error, 'บันทึกสถานะของหมดไม่สำเร็จ');
    }
  }

  // CSV Export
  function exportCSV() {
    if (activeMainTab === 'requests') {
      exportRequestsToCSV(filteredRequests, $items, `admin_requests_${requestFilter}.csv`);
    } else {
      exportItemsToCSV($items, 'admin_items_catalog.csv');
    }
  }

  function exportCompletedCSV() {
    exportRequestsToCSV(returnedRequests, $items, 'admin_completed_requests.csv');
  }

  function isValidImageUrl(value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function openAddItemModal() {
    editingItemId = '';
    form = emptyForm();
    itemError = '';
    itemSuccess = '';
    showItemModal = true;
  }

  function startEditItem(item) {
    editingItemId = item.id;
    itemError = '';
    itemSuccess = '';
    form = {
      name: item.name || '',
      category: item.category || '',
      description: item.description || '',
      image: item.image || '',
      available: Number(item.available ?? 0),
      total: Number(item.total ?? 1),
      location: item.location || '',
      is_active: item.is_active !== false,
    };
    showItemModal = true;
  }

  function cancelEditItem() {
    showItemModal = false;
    editingItemId = '';
    form = emptyForm();
    itemError = '';
  }

  async function submitItem() {
    itemError = '';
    const total = Number(form.total);
    const available = Number(form.available);
    if (!Number.isInteger(total) || total < 1 || !Number.isInteger(available) || available < 0 || available > total) {
      itemError = 'จำนวนพร้อมให้ยืมต้องอยู่ระหว่าง 0 ถึงจำนวนทั้งหมด';
      return;
    }
    const imageUrl = form.image?.trim() || '';
    if (imageUrl && !isValidImageUrl(imageUrl)) {
      itemError = 'URL รูปภาพไม่ถูกต้อง (ต้องขึ้นต้นด้วย http:// หรือ https:// หรือเว้นว่างไว้)';
      return;
    }
    saving = true;
    try {
      const data = {
        name: form.name?.trim() || '',
        category: form.category?.trim() || 'อุปกรณ์ไอที',
        description: form.description?.trim() || '',
        image: imageUrl,
        total,
        available,
        location: form.location?.trim() || '',
        is_active: Boolean(form.is_active),
      };
      if (editingItemId) {
        const updated = await updateItem(editingItemId, data);
        items.update((list) => list.map((entry) => (entry.id === updated.id ? updated : entry)));
        cancelEditItem();
        itemSuccess = `บันทึกการแก้ไข "${updated.name}" เรียบร้อยแล้ว`;
        toastMessage.set({ type: 'success', text: itemSuccess });
      } else {
        const created = await createItem(data);
        items.update((list) => [created, ...list]);
        cancelEditItem();
        itemSuccess = `เพิ่มรายการ "${created.name}" เรียบร้อยแล้ว`;
        toastMessage.set({ type: 'success', text: itemSuccess });
      }
    } catch (cause) {
      itemError = extractErrorMessage(
        cause,
        editingItemId
          ? 'แก้ไขรายการไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ PocketBase'
          : 'เพิ่มรายการไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ PocketBase',
      );
    } finally {
      saving = false;
    }
  }

  async function toggleItemStatus(item, activate) {
    itemError = '';
    itemSuccess = '';
    deletingId = item.id;
    try {
      const updated = await updateItem(item.id, { is_active: activate });
      items.update((list) => list.map((entry) => (entry.id === updated.id ? updated : entry)));
      itemSuccess = activate
        ? `เปิดใช้งาน "${item.name}" ให้ยืมในระบบแล้ว`
        : `ยกเลิกการใช้งาน "${item.name}" (ซ่อนจากผู้ยืม) เรียบร้อยแล้ว`;
      toastMessage.set({ type: 'success', text: itemSuccess });
    } catch (cause) {
      itemError = extractErrorMessage(cause, 'ปรับสถานะอุปกรณ์ไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ PocketBase');
      toastMessage.set({ type: 'error', text: itemError });
    } finally {
      deletingId = '';
    }
  }

  async function removeItem(item) {
    if (!confirm(`ต้องการลบ "${item.name}" ใช่ไหม?`)) return;
    itemError = '';
    itemSuccess = '';
    deletingId = item.id;
    try {
      await deleteItem(item.id);
      items.update((list) => list.filter((entry) => entry.id !== item.id));
      if (editingItemId === item.id) cancelEditItem();
      itemSuccess = `ลบ "${item.name}" ออกจากระบบเรียบร้อยแล้ว`;
      toastMessage.set({ type: 'success', text: itemSuccess });
    } catch (cause) {
      console.warn('Hard delete failed, falling back to soft delete:', cause);
      try {
        const updated = await updateItem(item.id, { is_active: false });
        items.update((list) => list.map((entry) => (entry.id === updated.id ? updated : entry)));
        if (editingItemId === item.id) cancelEditItem();
        itemSuccess = `เนื่องจาก "${item.name}" มีประวัติการยืมในระบบแล้ว จึงเปลี่ยนสถานะเป็น "ยกเลิกใช้งาน (ซ่อน)"`;
        toastMessage.set({ type: 'success', text: itemSuccess });
      } catch (softErr) {
        itemError = extractErrorMessage(
          softErr,
          extractErrorMessage(cause, 'ลบรายการไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ PocketBase'),
        );
        toastMessage.set({ type: 'error', text: itemError });
      }
    } finally {
      deletingId = '';
    }
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') { cancelApprove(); cancelReject(); if (showItemModal) cancelEditItem(); } }} />

<main class="mx-auto max-w-7xl px-4 py-6 sm:px-5 sm:py-8 lg:px-8 animate-fade-in-up">
  <AdminHeroHeader
    {activeMainTab}
    {isRealtime}
    {canManageItems}
    pendingActionCount={pendingRequests.length + pendingPickupRequests.length}
    borrowedRequestsCount={borrowedRequests.length}
    {overdueBorrowedCount}
    itemsCount={$items.length}
    filteredRequestsCount={filteredRequests.length}
    returnedRequestsCount={returnedRequests.length}
    onTabChange={(tab) => (activeMainTab = tab)}
    onAddItem={openAddItemModal}
    onExportCSV={exportCSV}
    onExportCompletedCSV={exportCompletedCSV}
  />

  {#if returnError}
    <div transition:slide={{ duration: 180 }} class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
      {returnError}
    </div>
  {/if}

  {#if activeMainTab === 'requests'}
    <AdminRequestsQueue
      requests={filteredRequests}
      allItems={$items}
      rangeRequestsCount={adminQueueTotalCount}
      returnedRequestsCount={returnedRequests.length}
      borrowedRequestsCount={borrowedRequests.length}
      {requestFilter}
      {hasLoadedRequests}
      {statsLoading}
      {approvingId}
      bind:approveComment
      {approveError}
      {rejectingId}
      bind:rejectComment
      {rejectError}
      {returningId}
      onSelectFilter={(filter) => (requestFilter = filter)}
      onExportSingle={(request) => exportSingleRequestToCSV(request, $items)}
      onReloadRequests={async () => { await loadRequests(); }}
      onStartApprove={startApprove}
      onCancelApprove={cancelApprove}
      onConfirmApprove={confirmApprove}
      onStartReject={startReject}
      onCancelReject={cancelReject}
      onConfirmReject={confirmReject}
      onRequestReturn={(request) => (confirmReturnRequest = request)}
    />
  {/if}

  {#if activeMainTab === 'items' && canManageItems}
    <AdminItemsManager
      items={$items}
      {displayedItems}
      bind:itemSearch
      bind:itemFilter
      {deletingId}
      onOpenAddModal={openAddItemModal}
      onStartEditItem={startEditItem}
      onToggleItemStatus={toggleItemStatus}
      onRemoveItem={removeItem}
    />
  {/if}

  <!-- BOTTOM SECTION: Prominent Stats Dashboard -->
  <section class="mt-14 border-t border-border pt-8" aria-label="สถิติภาพรวมระบบ">
    <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-bold text-foreground">ภาพรวมและสถิติระบบ</h2>
        <p class="mt-0.5 text-xs text-muted-foreground">
          วิเคราะห์แนวโน้มการยืม–คืนและสถานะอุปกรณ์ทั้งหมดในระบบ
        </p>
      </div>
    </div>

    <AdminStats
      stats={activeStats}
      {selectedRange}
      activeFilter={requestFilter}
      loading={statsLoading}
      error={statsError}
      {lastUpdated}
      {isRealtime}
      onRangeChange={handleRangeChange}
      onDrilldown={handleDrilldown}
      onRefresh={() => refreshDashboardData()}
    />
  </section>
</main>

<AdminItemModal
  open={showItemModal}
  {editingItemId}
  bind:form
  {saving}
  {itemError}
  onClose={cancelEditItem}
  onSubmit={submitItem}
/>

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
