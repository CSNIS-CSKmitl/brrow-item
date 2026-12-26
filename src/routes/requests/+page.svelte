<script>
  import { onMount, onDestroy } from 'svelte';
  import { Check, Download, Pencil, X } from '@lucide/svelte';
  import { items as mockItems } from '../../lib/mock-data.js';
  import { Button } from '#lib/components/ui';
  import { LoanItemsList, LoanStepper } from '#lib/components/loans';
  import { BorrowerPickupPanel } from '#lib/components/pickup';
  import { items, teachers, user, toastMessage } from '../../lib/stores.js';
  import { getMyLoanRequests, updateMyLoanRequest, cancelLoanRequest, pb } from '../../lib/pocketbase.js';
  import { canBypassTeacherApproval } from '../../lib/roles.js';
  import { getNowBangkokDateTimeLocalStr, isValidDueDate } from '../../lib/pickup.js';
  import { extractErrorMessage } from '../../lib/error.js';
  import { exportSingleRequestToCSV, formatDateTime } from '../../lib/csv.js';
  import { getStatusBadgeClass, getStatusDotClass } from '../../lib/status.js';

  let requests = [];
  let loading = true;
  let editingId = '';
  let editForm = { dueDate: '', note: '', teacher: '', quantities: {} };
  let editError = '';
  let saving = false;
  let unsub = null;
  let minDueDate = getNowBangkokDateTimeLocalStr();

  $: bypassTeacher = canBypassTeacherApproval($user);
  $: editDueDateValid = isValidDueDate(editForm.dueDate);
  $: editDueDateError =
    editForm.dueDate && !editDueDateValid
      ? 'ไม่สามารถเลือกวันหรือเวลาคืนในอดีตได้'
      : '';

  const steps = [
    { key: 'pending_teacher', label: 'รอ อจ. รับทราบ' },
    { key: 'pending_caretaker', label: 'รอผู้ดูแลตรวจสอบ' },
    { key: 'approved', label: 'อนุมัติแล้ว' }
  ];
  const labels = {
    pending_teacher: 'รอ อจ. รับทราบ',
    pending_caretaker: 'รอผู้ดูแลตรวจสอบ',
    approved: 'อนุมัติแล้ว',
    returned: 'คืนแล้ว',
    rejected: 'ไม่อนุมัติ',
    cancelled: 'ยกเลิกแล้ว'
  };

  async function loadMyRequests() {
    try {
      requests = await getMyLoanRequests();
    } catch (e) {
      console.warn('[requests] loadMyRequests failed:', e);
      requests = [];
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    await loadMyRequests();
    try {
      unsub = await pb.collection('loan_requests').subscribe('*', () => {
        void loadMyRequests();
      });
    } catch (e) {
      console.warn('[requests] realtime subscribe failed:', e);
    }
  });

  onDestroy(() => {
    if (unsub) unsub();
  });

  function itemName(id) {
    return $items.find((item) => item.id === id)?.name || mockItems.find((item) => item.id === id)?.name || id;
  }

  function requestItems(request) {
    return request.expand?.items || request.items || request.itemIds || [];
  }

  function requestQuantity(request, itemOrId) {
    const id = typeof itemOrId === 'object' ? itemOrId.id : itemOrId;
    return Math.max(1, Number(request.quantities?.[id]) || 1);
  }

  function canEdit(request) {
    return request.status === 'pending_teacher' || request.status === 'pending_caretaker';
  }

  function stepIndex(status) {
    if (status === 'returned') return steps.length;
    return steps.findIndex((step) => step.key === status);
  }

  function formatDate(value) {
    return formatDateTime(value);
  }

  function teacherName(request) {
    const teacher = request.expand?.teacher;
    if (teacher?.name && teacher?.email) return `${teacher.name} (${teacher.email})`;
    if (teacher?.name) return teacher.name;
    if (teacher?.email) return teacher.email;
    const found = $teachers.find((entry) => entry.id === request.teacher);
    if (found?.name && found?.email) return `${found.name} (${found.email})`;
    if (found?.name) return found.name;
    if (found?.email) return found.email;
    return 'ไม่ระบุอาจารย์';
  }

  function statusLabel(request) {
    if (request.status === 'rejected' && request.teacherComment) return 'อาจารย์ไม่อนุมัติ';
    if (request.status === 'rejected' && request.adminComment) return 'ผู้ดูแลไม่อนุมัติ';
    return labels[request.status] || request.status;
  }

  function startEditing(request) {
    editingId = request.id;
    editError = '';
    minDueDate = getNowBangkokDateTimeLocalStr();
    let formattedDue = '';
    if (request.dueDate) {
      const d = new Date(request.dueDate.replace(' ', 'T'));
      if (!Number.isNaN(d.getTime())) {
        const pad = (n) => String(n).padStart(2, '0');
        formattedDue = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } else {
        formattedDue = request.dueDate.slice(0, 16);
      }
    }
    editForm = {
      dueDate: formattedDue,
      note: request.note || '',
      teacher: request.teacher || '',
      quantities: Object.fromEntries(requestItems(request).map((item) => [typeof item === 'object' ? item.id : item, requestQuantity(request, item)]))
    };
  }

  async function saveEditing(request) {
    editError = '';
    saving = true;
    try {
      await updateMyLoanRequest(request.id, editForm);
      await loadMyRequests();
      editingId = '';
      toastMessage.set({ type: 'success', text: 'บันทึกการแก้ไขคำขอยืมเรียบร้อยแล้ว' });
    } catch (error) {
      editError = extractErrorMessage(error, 'บันทึกการแก้ไขไม่สำเร็จ');
      toastMessage.set({ type: 'error', text: editError });
    } finally {
      saving = false;
    }
  }

  async function cancelRequest(request) {
    if (!window.confirm('ยืนยันยกเลิกคำขอยืมนี้หรือไม่')) return;
    try {
      await cancelLoanRequest(request.id);
      await loadMyRequests();
      editingId = '';
      toastMessage.set({ type: 'success', text: 'ยกเลิกคำขอยืมเรียบร้อยแล้ว' });
    } catch (error) {
      editError = extractErrorMessage(error, 'ยกเลิกคำขอไม่สำเร็จ');
      toastMessage.set({ type: 'error', text: editError });
    }
  }
</script>

<main class="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
  <div class="mb-6 flex items-end justify-between gap-3 border-b border-border pb-4">
    <h1 class="text-2xl font-medium tracking-[-0.02em] text-foreground sm:text-3xl">คำขอยืม</h1>
    {#if !loading}
      <span class="font-mono text-xs tabular-nums text-muted-foreground">{requests.length} รายการ</span>
    {/if}
  </div>

  {#if loading}
    <div class="space-y-4" aria-busy="true" aria-label="กำลังโหลดคำขอยืม">
      {#each Array(3) as _}
        <div class="rounded-xl border border-border bg-card p-5">
          <div class="flex items-center justify-between gap-4">
            <div class="space-y-2">
              <div class="h-3 w-36 rounded bg-muted"></div>
              <div class="h-5 w-48 rounded bg-muted"></div>
            </div>
            <div class="h-5 w-24 rounded bg-muted"></div>
          </div>
          <div class="mt-4 h-20 rounded-lg bg-muted/70"></div>
        </div>
      {/each}
    </div>
  {:else if requests.length === 0}
    <div class="rounded-xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
      <p>ยังไม่มีคำขอยืมของคุณ</p>
      <a class="mt-4 inline-flex rounded-lg bg-foreground px-4 py-2 text-xs font-medium text-background transition-opacity hover:opacity-90" href="/catalog">ไปเลือกของ</a>
    </div>
  {:else}
    <div class="space-y-4">
      {#each requests as request}
        {@const currentStep = stepIndex(request.status)}
        <article class="rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
            <div>
              <p class="font-mono text-xs tabular-nums text-muted-foreground">ส่งคำขอ {formatDate(request.created)}</p>
              <h2 class="mt-0.5 text-base font-medium tracking-[-0.01em] text-foreground">รายละเอียดคำขอยืม</h2>
            </div>
            <span class="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-foreground">
              <span class="h-1.5 w-1.5 rounded-full {getStatusDotClass(request.status)}"></span>
              {statusLabel(request)}
            </span>
          </div>

          <div class="py-3">
            <LoanItemsList {request} allItems={$items} />
            <dl class="mt-3 divide-y divide-border/70 border-t border-border/70 text-xs sm:text-sm">
              <div class="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between">
                <dt class="text-muted-foreground">อาจารย์ผู้รับทราบ</dt>
                <dd class="break-words font-medium text-foreground sm:text-right">{teacherName(request)}</dd>
              </div>
              <div class="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between">
                <dt class="text-muted-foreground">กำหนดเวลาคืน</dt>
                <dd class="font-mono font-medium tabular-nums text-foreground sm:text-right">{formatDate(request.dueDate)}</dd>
              </div>
              {#if request.approvedAt}
                <div class="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <dt class="text-muted-foreground">อนุมัติเมื่อ</dt>
                  <dd class="font-mono tabular-nums text-foreground sm:text-right">{formatDate(request.approvedAt)}</dd>
                </div>
              {/if}
              {#if request.note}
                <div class="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <dt class="shrink-0 text-muted-foreground">หมายเหตุ</dt>
                  <dd class="text-foreground sm:text-right">{request.note}</dd>
                </div>
              {/if}
            </dl>
            {#if (request.asset_tags || request.adminComment) && request.status !== 'rejected'}
              <div class="mt-3 border-t border-border pt-3">
                <span class="text-xs text-muted-foreground">หมายเลขเครื่อง / MAC Address</span>
                <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {#each (request.asset_tags || request.adminComment || '').split(',').map((s) => s.trim()).filter(Boolean) as mac}
                    <span class="inline-flex items-center rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs tabular-nums text-foreground">
                      {mac}
                    </span>
                  {/each}
                </div>
              </div>
            {/if}
          </div>

          <BorrowerPickupPanel {request} onUpdated={loadMyRequests} />

          {#if canEdit(request)}
            {#if editingId === request.id}
              <form class="mt-4 space-y-4 border-t border-border pt-4" on:submit|preventDefault={() => saveEditing(request)}>
                <div class="flex items-center justify-between gap-3">
                  <p class="text-sm font-medium text-foreground">แก้ไขคำขอ</p>
                  <button type="button" class="text-xs font-medium text-muted-foreground hover:text-foreground" on:click={() => editingId = ''}>ยกเลิก</button>
                </div>
                {#if !bypassTeacher}
                  <label>อาจารย์ผู้รับทราบ
                    <select bind:value={editForm.teacher} required>
                      <option value="">เลือก อจ.</option>
                      {#each $teachers as teacher}
                        <option value={teacher.id}>{teacher.name ? `${teacher.name}${teacher.email ? ` (${teacher.email})` : ''}` : (teacher.email || teacher.id)}</option>
                      {/each}
                    </select>
                  </label>
                {/if}
                <label>วันและเวลาที่ต้องการคืน
                  <input
                    type="datetime-local"
                    min={minDueDate}
                    bind:value={editForm.dueDate}
                    class={editDueDateError ? 'border-destructive' : ''}
                    required
                  />
                  {#if editDueDateError}
                    <p class="mt-1 text-xs font-medium text-destructive">{editDueDateError}</p>
                  {/if}
                </label>
                <div>
                  <p class="text-xs font-medium text-muted-foreground">จำนวนที่ต้องการ</p>
                  <div class="mt-2 space-y-2">
                    {#each requestItems(request) as itemOrId}
                      {@const itemId = typeof itemOrId === 'object' ? itemOrId.id : itemOrId}
                      {@const item = typeof itemOrId === 'object' ? itemOrId : $items.find((entry) => entry.id === itemId)}
                      <label class="flex items-center justify-between gap-3 text-sm">
                        <span>{item?.name || itemName(itemId)}</span>
                        <input class="w-20 rounded-lg border border-border bg-card p-2 text-center font-mono tabular-nums" type="number" min="1" max={Math.max(1, Number(item?.available) || 99)} bind:value={editForm.quantities[itemId]} />
                      </label>
                    {/each}
                  </div>
                </div>
                <label>หมายเหตุ <span class="font-normal text-muted-foreground">(ไม่บังคับ)</span>
                  <textarea bind:value={editForm.note} rows="3"></textarea>
                </label>
                {#if editError}<p class="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{editError}</p>{/if}
                <div class="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving || (!bypassTeacher && !editForm.teacher) || !editForm.dueDate || !editDueDateValid}>
                    {saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                  </Button>
                </div>
              </form>
            {:else}
              <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <button type="button" class="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors" on:click={() => startEditing(request)}>
                  <Pencil size={13} strokeWidth={1.5} />แก้ไขคำขอ
                </button>
                <button type="button" class="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors" on:click={() => cancelRequest(request)}>
                  <X size={13} strokeWidth={1.5} />ยกเลิกคำขอ
                </button>
                <span class="text-xs text-muted-foreground">แก้ไขหรือยกเลิกได้ก่อนขั้นตอนถัดไปรับคำขอ</span>
              </div>
            {/if}
          {/if}

          {#if request.status === 'rejected' || request.status === 'cancelled'}
            <div class="mt-4 border-t border-border pt-3 text-sm text-destructive">
              <div class="flex items-center gap-2 font-medium">
                <X size={16} strokeWidth={1.5} /> {request.status === 'cancelled' ? 'คำขอนี้ถูกยกเลิกแล้ว' : request.teacherComment ? 'อาจารย์ไม่อนุมัติคำขอนี้' : request.adminComment ? 'ผู้ดูแลไม่อนุมัติคำขอนี้' : 'คำขอนี้ไม่ผ่านการอนุมัติ'}
              </div>
              {#if request.teacherComment || request.adminComment}
                <p class="mt-1 pl-6 text-xs text-muted-foreground">เหตุผล: {request.teacherComment || request.adminComment}</p>
              {/if}
            </div>
          {:else}
            <LoanStepper {request} />
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</main>
