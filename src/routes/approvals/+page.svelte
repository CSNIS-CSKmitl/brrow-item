<script>
  import { onMount, onDestroy } from 'svelte';
  import { Clock3, History } from '@lucide/svelte';
  import { ApprovalRequestCard } from '#lib/components/approvals';
  import { items, user, teachers } from '../../lib/stores.js';
  import { getLoanRequests, updateLoanStatus, updateLoanQuantities, isTeacher, pb } from '../../lib/pocketbase.js';
  import { extractErrorMessage } from '../../lib/error.js';

  let requests = $state([]);
  let loading = $state(true);
  let activeTab = $state('pending'); // 'pending' | 'history' | 'all'

  // Reject state
  let rejectingId = $state('');
  let rejectComment = $state('');
  let rejectError = $state('');

  // Edit quantities state
  let editingQuantitiesId = $state('');
  let editQuantities = $state({});
  let quantityError = $state('');
  let savingQuantities = $state(false);

  let unsub = null;

  async function loadApprovalRequests() {
    try {
      if ($user?.id && isTeacher($user)) {
        const allTeacherRequests = await getLoanRequests('', $user.id);
        requests = allTeacherRequests.filter(
          (r) => r.teacher === $user.id && r.requester !== $user.id
        );
      } else {
        requests = [];
      }
    } catch (error) {
      console.warn('[approvals] loadApprovalRequests failed:', error);
      requests = [];
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    await loadApprovalRequests();
    try {
      unsub = await pb.collection('loan_requests').subscribe('*', () => {
        void loadApprovalRequests();
      });
    } catch (error) {
      console.warn('[approvals] realtime subscribe failed:', error);
    }
  });

  onDestroy(() => {
    if (unsub) unsub();
  });

  let pendingRequests = $derived(requests.filter((r) => r.status === 'pending_teacher'));
  let historyRequests = $derived(requests.filter((r) => r.status !== 'pending_teacher'));
  let filteredRequests = $derived(
    activeTab === 'pending'
      ? pendingRequests
      : activeTab === 'history'
        ? historyRequests
        : requests,
  );
  let isTeacherUser = $derived(isTeacher($user));

  function requestItems(request) {
    return request.expand?.items || request.items || request.itemIds || [];
  }

  function requestQuantity(request, itemOrId) {
    const id = typeof itemOrId === 'object' ? itemOrId.id : itemOrId;
    return Math.max(1, Number(request.quantities?.[id]) || 1);
  }

  function startQuantityEditing(request) {
    editingQuantitiesId = request.id;
    quantityError = '';
    editQuantities = Object.fromEntries(
      requestItems(request).map((item) => [
        typeof item === 'object' ? item.id : item,
        requestQuantity(request, item),
      ])
    );
  }

  async function saveQuantityEditing(request) {
    quantityError = '';
    savingQuantities = true;
    try {
      const normalized = Object.fromEntries(
        Object.entries(editQuantities).map(([id, value]) => [id, Math.max(1, Number(value) || 1)])
      );
      await updateLoanQuantities(request.id, normalized);
      await loadApprovalRequests();
      editingQuantitiesId = '';
    } catch (error) {
      quantityError = extractErrorMessage(error, 'บันทึกจำนวนไม่สำเร็จ');
    } finally {
      savingQuantities = false;
    }
  }

  function startReject(request) {
    rejectingId = request.id;
    rejectComment = '';
    rejectError = '';
  }

  function cancelReject() {
    rejectingId = '';
    rejectComment = '';
    rejectError = '';
  }

  async function confirmReject(request) {
    if (!rejectComment.trim()) {
      rejectError = 'กรุณาระบุเหตุผลที่ไม่รับทราบ';
      return;
    }
    rejectError = '';
    try {
      await updateLoanStatus(request.id, 'rejected', rejectComment, { asTeacher: true });
      await loadApprovalRequests();
      cancelReject();
    } catch (error) {
      rejectError = extractErrorMessage(error, 'บันทึกการไม่รับทราบไม่สำเร็จ');
    }
  }

  async function handleTeacherApprove(request) {
    try {
      await updateLoanStatus(request.id, 'pending_caretaker', '', { asTeacher: true });
      await loadApprovalRequests();
    } catch (error) {
      alert(extractErrorMessage(error, 'บันทึกการรับทราบไม่สำเร็จ'));
    }
  }
</script>

<main class="mx-auto max-w-5xl px-4 py-8 sm:px-5 sm:py-12 lg:px-8">
  <div class="flex flex-col justify-between gap-4 md:flex-row md:items-center mb-8">
    <div>
      <p class="eyebrow"><Clock3 size={14} /> LOAN WORKFLOW</p>
      <h1 class="mt-2 text-3xl font-bold text-foreground">
        ระบบรับทราบคำขอยืม (อาจารย์)
      </h1>
      <p class="mt-2 text-sm text-muted-foreground">
        ตรวจสอบและรับทราบคำขอยืมอุปกรณ์ที่นักศึกษาส่งถึงคุณโดยเฉพาะ
      </p>
    </div>
  </div>

  <!-- Filter Tabs (Pending, History, All) -->
  <div class="mb-6 flex flex-nowrap items-center gap-2 overflow-x-auto border-b border-border pb-3 sm:flex-wrap sm:overflow-visible">
    <button
      type="button"
      class="min-h-10 shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition {activeTab === 'pending' ? 'bg-amber-600 text-white shadow-sm' : 'bg-card text-muted-foreground hover:bg-muted'}"
      onclick={() => (activeTab = 'pending')}
    >
      รอ อจ. รับทราบ
      <span class="ml-1.5 rounded-full px-2 py-0.5 text-xs {activeTab === 'pending' ? 'bg-white/25 text-white' : 'bg-muted text-muted-foreground'}">
        {pendingRequests.length}
      </span>
    </button>

    <button
      type="button"
      class="min-h-10 shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition {activeTab === 'history' ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-card text-muted-foreground hover:bg-muted'}"
      onclick={() => (activeTab = 'history')}
    >
      <History size={14} class="inline -mt-0.5 mr-1" />
      ประวัติการพิจารณา
      <span class="ml-1.5 rounded-full px-2 py-0.5 text-xs {activeTab === 'history' ? 'bg-primary-foreground/25 text-primary-foreground' : 'bg-muted text-muted-foreground'}">
        {historyRequests.length}
      </span>
    </button>

    <button
      type="button"
      class="min-h-10 shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition {activeTab === 'all' ? 'bg-foreground text-background shadow-sm' : 'bg-card text-muted-foreground hover:bg-muted'}"
      onclick={() => (activeTab = 'all')}
    >
      ทั้งหมด
      <span class="ml-1.5 rounded-full px-2 py-0.5 text-xs {activeTab === 'all' ? 'bg-background/25 text-background' : 'bg-muted text-muted-foreground'}">
        {requests.length}
      </span>
    </button>
  </div>

  <!-- Requests List -->
  <div class="space-y-4">
    {#if loading}
      <div class="space-y-4" aria-busy="true" aria-label="กำลังโหลดรายการคำขอ">
        {#each Array(3) as _}
          <div class="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-2">
                <div class="h-5 w-44 animate-pulse rounded bg-muted"></div>
                <div class="h-3 w-64 animate-pulse rounded bg-muted/70"></div>
              </div>
              <div class="h-8 w-24 animate-pulse rounded-lg bg-muted/70"></div>
            </div>
            <div class="mt-4 h-20 animate-pulse rounded-xl bg-muted/60"></div>
          </div>
        {/each}
      </div>
    {:else if filteredRequests.length === 0}
      <div class="rounded-2xl border border-dashed border-border py-16 text-center text-muted-foreground">
        {#if activeTab === 'pending'}
          ไม่มีคำขอที่รอคุณรับทราบในขณะนี้
        {:else if activeTab === 'history'}
          ยังไม่มีประวัติการพิจารณาคำขอของคุณ
        {:else}
          ยังไม่มีรายการคำขอที่ส่งถึงคุณ
        {/if}
      </div>
    {/if}

    {#each filteredRequests as request (request.id)}
      <ApprovalRequestCard
        {request}
        allItems={$items}
        teachersList={$teachers}
        currentUser={$user}
        {isTeacherUser}
        {editingQuantitiesId}
        bind:editQuantities
        {quantityError}
        {savingQuantities}
        {rejectingId}
        bind:rejectComment
        {rejectError}
        onStartQuantityEditing={startQuantityEditing}
        onCancelQuantityEditing={() => (editingQuantitiesId = '')}
        onSaveQuantityEditing={saveQuantityEditing}
        onStartReject={startReject}
        onCancelReject={cancelReject}
        onConfirmReject={confirmReject}
        onApprove={handleTeacherApprove}
      />
    {/each}
  </div>
</main>
