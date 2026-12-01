<script>
  import { onMount, onDestroy } from 'svelte';
  import { Check, Clock3, History, X } from '@lucide/svelte';
  import Button from '../../lib/components/Button.svelte';
  import LoanItemsList from '../../lib/components/LoanItemsList.svelte';
  import { items as mockItems } from '../../lib/mock-data.js';
  import { items, user, teachers } from '../../lib/stores.js';
  import { getLoanRequests, updateLoanStatus, updateLoanQuantities, isTeacher, pb } from '../../lib/pocketbase.js';
  import { formatDateTime } from '../../lib/csv.js';
  import { getStatusBadgeClass, getStatusDotClass } from '../../lib/status.js';

  const labels = {
    pending_teacher: 'รอ อจ. รับทราบ',
    pending_caretaker: 'รอคนดูแลอนุมัติ',
    approved: 'อนุมัติแล้ว',
    returned: 'คืนแล้ว',
    rejected: 'ไม่อนุมัติ',
    cancelled: 'ยกเลิกแล้ว',
  };

  let requests = [];
  let loading = true;
  let activeTab = 'pending'; // 'pending' | 'history' | 'all'

  // Reject state
  let rejectingId = '';
  let rejectComment = '';
  let rejectError = '';

  // Edit quantities state
  let editingQuantitiesId = '';
  let editQuantities = {};
  let quantityError = '';
  let savingQuantities = false;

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
    } catch (error) {}
  });

  onDestroy(() => {
    if (unsub) unsub();
  });

  // Filter requests based on active tab
  $: pendingRequests = requests.filter((r) => r.status === 'pending_teacher');
  $: historyRequests = requests.filter((r) => r.status !== 'pending_teacher');

  $: filteredRequests =
    activeTab === 'pending'
      ? pendingRequests
      : activeTab === 'history'
        ? historyRequests
        : requests;

  function itemName(id) {
    return $items.find((item) => item.id === id)?.name || mockItems.find((item) => item.id === id)?.name || id;
  }

  function formatDate(value) {
    return formatDateTime(value);
  }

  function statusLabel(request) {
    if (request.status === 'rejected' && request.teacherComment) return 'อาจารย์ไม่อนุมัติ';
    if (request.status === 'rejected' && request.adminComment) return 'ผู้ดูแลไม่อนุมัติ';
    return labels[request.status] || request.status;
  }

  function teacherName(request) {
    const t = request.expand?.teacher;
    if (t?.name && t?.email) return `${t.name} (${t.email})`;
    if (t?.name) return t.name;
    if (t?.email) return t.email;
    const found = $teachers.find((entry) => entry.id === request.teacher);
    if (found?.name && found?.email) return `${found.name} (${found.email})`;
    if (found?.name) return found.name;
    if (found?.email) return found.email;
    return request.teacher || 'ไม่ระบุอาจารย์';
  }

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
      quantityError = error?.response?.message || 'บันทึกจำนวนไม่สำเร็จ';
    } finally {
      savingQuantities = false;
    }
  }

  async function cancelPendingRequest(request) {
    if (!window.confirm('ยืนยันยกเลิกคำขอนี้หรือไม่')) return;
    try {
      await updateLoanStatus(request.id, 'cancelled', '', { asTeacher: true });
      await loadApprovalRequests();
    } catch (error) {
      alert(error?.response?.message || 'ยกเลิกคำขอไม่สำเร็จ');
    }
  }

  // Reject flow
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
      rejectError = error?.response?.message || 'บันทึกการไม่รับทราบไม่สำเร็จ';
    }
  }

  // Teacher direct approve flow (no comment or reason needed)
  async function handleTeacherApprove(request) {
    try {
      await updateLoanStatus(request.id, 'pending_caretaker', '', { asTeacher: true });
      await loadApprovalRequests();
    } catch (error) {
      alert(error?.response?.message || 'บันทึกการรับทราบไม่สำเร็จ');
    }
  }
</script>

<main class="mx-auto max-w-5xl px-5 py-12 lg:px-8">
  <div class="flex flex-col justify-between gap-4 md:flex-row md:items-center mb-8">
    <div>
      <p class="eyebrow"><Clock3 size={14} /> LOAN WORKFLOW</p>
      <h1 class="mt-2 text-3xl font-bold text-ink">
        ระบบรับทราบคำขอยืม (อาจารย์)
      </h1>
      <p class="mt-2 text-sm text-[#7c857e]">
        ตรวจสอบและรับทราบคำขอยืมอุปกรณ์ที่นักศึกษาส่งถึงคุณโดยเฉพาะ
      </p>
    </div>
  </div>

  <!-- Filter Tabs (Pending, History, All) -->
  <div class="mb-6 flex flex-wrap items-center gap-2 border-b border-[#e4e5de] pb-3">
    <button
      type="button"
      class="rounded-xl px-4 py-2 text-sm font-bold transition {activeTab === 'pending' ? 'bg-amber-600 text-white shadow-sm' : 'bg-white text-[#6b756d] hover:bg-[#f2f5f1]'}"
      on:click={() => (activeTab = 'pending')}
    >
      รอ อจ. รับทราบ
      <span class="ml-1.5 rounded-full px-2 py-0.5 text-xs {activeTab === 'pending' ? 'bg-white/25 text-white' : 'bg-[#eef2ed] text-[#717b73]'}">
        {pendingRequests.length}
      </span>
    </button>

    <button
      type="button"
      class="rounded-xl px-4 py-2 text-sm font-bold transition {activeTab === 'history' ? 'bg-sage text-white shadow-sm' : 'bg-white text-[#6b756d] hover:bg-[#f2f5f1]'}"
      on:click={() => (activeTab = 'history')}
    >
      <History size={14} class="inline -mt-0.5 mr-1" />
      ประวัติการพิจารณา
      <span class="ml-1.5 rounded-full px-2 py-0.5 text-xs {activeTab === 'history' ? 'bg-white/25 text-white' : 'bg-[#eef2ed] text-[#717b73]'}">
        {historyRequests.length}
      </span>
    </button>

    <button
      type="button"
      class="rounded-xl px-4 py-2 text-sm font-bold transition {activeTab === 'all' ? 'bg-[#3b453e] text-white shadow-sm' : 'bg-white text-[#6b756d] hover:bg-[#f2f5f1]'}"
      on:click={() => (activeTab = 'all')}
    >
      ทั้งหมด
      <span class="ml-1.5 rounded-full px-2 py-0.5 text-xs {activeTab === 'all' ? 'bg-white/25 text-white' : 'bg-[#eef2ed] text-[#717b73]'}">
        {requests.length}
      </span>
    </button>
  </div>

  <!-- Requests List -->
  <div class="space-y-4">
    {#if loading}
      {#each Array(3) as _}
        <div class="rounded-2xl border border-[#e4e5de] bg-white p-5 shadow-xs">
          <div class="flex items-center justify-between gap-4">
            <div class="space-y-2">
              <div class="h-5 w-44 animate-pulse rounded bg-[#e4e9e2]"></div>
              <div class="h-3 w-64 animate-pulse rounded bg-[#eef2ec]"></div>
            </div>
            <div class="h-8 w-24 animate-pulse rounded-lg bg-[#eef2ec]"></div>
          </div>
          <div class="mt-4 h-20 animate-pulse rounded-xl bg-[#f3f6f1]"></div>
        </div>
      {/each}
    {:else if filteredRequests.length === 0}
      <div class="rounded-2xl border border-dashed border-[#d8d8d0] py-16 text-center text-[#7c857e]">
        {#if activeTab === 'pending'}
          ไม่มีคำขอที่รอคุณรับทราบในขณะนี้
        {:else if activeTab === 'history'}
          ยังไม่มีประวัติการพิจารณาคำขอของคุณ
        {:else}
          ยังไม่มีรายการคำขอที่ส่งถึงคุณ
        {/if}
      </div>
    {/if}

    {#each filteredRequests as request}
      <article class="rounded-2xl border border-[#e4e5de] bg-white p-5 shadow-sm">
        <div class="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-bold text-ink">คำขอของ {request.borrowerName}</h2>
              <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold {getStatusBadgeClass(request.status)}">
                <span class="h-1.5 w-1.5 rounded-full {getStatusDotClass(request.status)}"></span>
                {statusLabel(request)}
              </span>
            </div>

            <LoanItemsList {request} allItems={$items} />
            <p class="text-sm text-[#778078] pt-1">
              กำหนดเวลาคืน: <b class="text-ink">{formatDate(request.dueDate)}</b> · อีเมล: {request.email}
            </p>
            {#if request.approvedAt}
              <p class="text-sm text-emerald-800">
                อนุมัติเมื่อ: <b>{formatDate(request.approvedAt)}</b>
              </p>
            {/if}
            <p class="text-xs text-[#9aa29b]">ผู้ส่งคำขอ: {request.expand?.requester?.name || request.borrowerName || '-'} · วันที่สร้าง: {formatDate(request.created)}</p>
            {#if (request.status === 'approved' || request.status === 'returned') && (request.caretaker || request.approved_by)}
              <p class="text-sm text-emerald-800">
                อนุมัติโดย: <b>{request.expand?.caretaker?.name || request.expand?.approved_by?.name || request.expand?.caretaker?.email || request.caretaker}</b>
              </p>
            {/if}
            {#if request.returnedAt}
              <p class="text-sm text-teal-800">
                คืนของเมื่อ: <b>{formatDate(request.returnedAt)}</b>
              </p>
            {/if}
            <p class="text-sm text-[#778078] flex flex-wrap items-center gap-1.5">
              <span>อาจารย์ผู้รับทราบ / ขออนุมัติ:</span>
              <span class="inline-flex items-center rounded-md bg-[#eef4ee] px-2.5 py-0.5 text-xs font-bold text-[#2d5236] border border-[#d3e3d4]">
                {teacherName(request)}
              </span>
            </p>
            <p class="text-xs text-[#9aa29b]">
              ส่งคำขอเมื่อ: {formatDate(request.created)}
            </p>

            {#if request.note}
              <p class="text-sm text-[#666f67] bg-[#f8faf7] p-2.5 rounded-lg border border-[#eef2eb]">
                <b>หมายเหตุจากผู้ยืม:</b> {request.note}
              </p>
            {/if}

            <!-- Comment display -->
            {#if request.teacherComment}
              <p class="rounded-lg bg-[#f9f9f6] border border-[#ecece4] px-3 py-2 text-sm text-[#5f6861]">
                <b>ความเห็นจากอาจารย์:</b> {request.teacherComment}
              </p>
            {/if}
            {#if request.status === 'rejected' && request.adminComment}
              <p class="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-800">
                <b>เหตุผลที่ไม่อนุมัติ (ผู้ดูแล):</b> {request.adminComment}
              </p>
            {/if}
            {#if request.asset_tags || (request.status !== 'rejected' && request.adminComment)}
              <div class="rounded-lg bg-[#f4f7f4] border border-[#dbe7dc] px-3 py-2 text-sm text-[#355238]">
                <span class="text-xs font-bold text-[var(--accent-ink)]">หมายเลขเครื่อง / เลขครุภัณฑ์ / MAC Address:</span>
                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  {#each (request.asset_tags || (request.status !== 'rejected' ? request.adminComment : '') || '').split(',').map((s) => s.trim()).filter(Boolean) as mac}
                    <span class="inline-flex items-center font-mono text-xs font-bold bg-white border border-[#c6d7c7] px-2.5 py-1 rounded-md text-ink shadow-2xs">
                      {mac}
                    </span>
                  {/each}
                </div>
              </div>
            {/if}
          </div>

          <!-- Action Buttons for Assigned Teacher -->
          {#if isTeacher($user) && request.teacher === $user?.id && request.status === 'pending_teacher'}
            <div class="flex flex-wrap gap-2 self-start">
              <Button variant="outline" size="sm" on:click={() => startQuantityEditing(request)}>
                <Check size={15} /> แก้จำนวน
              </Button>
              <Button variant="outline" size="sm" on:click={() => cancelPendingRequest(request)}>
                <X size={15} /> ยกเลิกคำขอ
              </Button>
              <Button variant="outline" size="sm" on:click={() => startReject(request)}>
                <X size={15} /> ไม่รับทราบ
              </Button>
              <Button size="sm" on:click={() => handleTeacherApprove(request)}>
                <Check size={15} /> รับทราบ
              </Button>
            </div>
          {/if}
        </div>

        {#if editingQuantitiesId === request.id}
          <div class="mt-4 rounded-xl border border-[#dce5dc] bg-[#fbfcfa] p-4">
            <p class="text-sm font-bold text-ink">แก้ไขจำนวนที่ขอยืม</p>
            <div class="mt-3 grid gap-2 md:grid-cols-2">
              {#each requestItems(request) as itemOrId}
                {@const itemId = typeof itemOrId === 'object' ? itemOrId.id : itemOrId}
                {@const item = typeof itemOrId === 'object' ? itemOrId : $items.find((entry) => entry.id === itemId)}
                <label class="flex items-center justify-between gap-3 rounded-lg bg-white p-2 text-sm">
                  <span>{item?.name || itemName(itemId)}</span>
                  <input class="w-20 rounded-lg border border-[#c4d6c5] p-2 text-center" type="number" min="1" max={Math.max(1, Number(item?.available) || 99)} bind:value={editQuantities[itemId]} />
                </label>
              {/each}
            </div>
            {#if quantityError}<p class="mt-2 text-xs text-red-600">{quantityError}</p>{/if}
            <div class="mt-3 flex gap-2">
              <Button variant="outline" size="sm" on:click={() => (editingQuantitiesId = '')}>ยกเลิก</Button>
              <Button size="sm" disabled={savingQuantities} on:click={() => saveQuantityEditing(request)}>{savingQuantities ? 'กำลังบันทึก...' : 'บันทึกจำนวน'}</Button>
            </div>
          </div>
        {/if}

        <!-- Inline Form for Rejecting with Reason -->
        {#if rejectingId === request.id}
          <div class="mt-4 rounded-xl border border-[#f2cfc9] bg-[#fff8f6] p-4">
            <label class="text-sm font-bold text-ink">
              เหตุผลที่ไม่รับทราบ
              <textarea
                bind:value={rejectComment}
                rows="2"
                required
                placeholder="ระบุเหตุผลให้ผู้ขอยืมทราบอย่างชัดเจน"
                class="mt-1 w-full rounded-lg border border-[#e5b8b0] p-2.5 text-sm"
              ></textarea>
            </label>
            {#if rejectError}
              <p class="mt-1 text-xs text-[#b14d42]">{rejectError}</p>
            {/if}
            <div class="mt-3 flex gap-2">
              <Button variant="outline" size="sm" on:click={cancelReject}>ยกเลิก</Button>
              <Button size="sm" on:click={() => confirmReject(request)}>
                <X size={15} /> ยืนยันไม่รับทราบ
              </Button>
            </div>
          </div>
        {/if}
      </article>
    {/each}
  </div>
</main>
