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

<main class="mx-auto max-w-5xl px-5 py-12 lg:px-8">
  <div class="mb-8">
    <h1 class="text-3xl font-bold text-foreground">คำขอยืม</h1>
  </div>

  {#if loading}
    <div class="space-y-4" aria-busy="true" aria-label="กำลังโหลดคำขอยืม">
      {#each Array(3) as _}
        <div class="rounded-2xl border border-border bg-card p-6 shadow-xs">
          <div class="flex items-center justify-between gap-4">
            <div class="space-y-2">
              <div class="h-3 w-36 animate-pulse rounded bg-muted"></div>
              <div class="h-5 w-48 animate-pulse rounded bg-muted"></div>
            </div>
            <div class="h-7 w-28 animate-pulse rounded-full bg-muted"></div>
          </div>
          <div class="mt-4 h-24 animate-pulse rounded-xl bg-muted/70"></div>
        </div>
      {/each}
    </div>
  {:else if requests.length === 0}
    <div class="rounded-2xl border border-dashed border-border py-16 text-center text-muted-foreground">
      ยังไม่มีคำขอยืมของคุณ
      <a class="mt-4 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground" href="/catalog">ไปเลือกของ</a>
    </div>
  {:else}
    <div class="space-y-5">
      {#each requests as request}
        {@const currentStep = stepIndex(request.status)}
        <article class="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm md:p-6">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="text-xs font-bold text-muted-foreground">คำขอเมื่อ {formatDate(request.created)}</p>
              <h2 class="mt-1 text-lg font-bold text-foreground">ของที่ขอยืม</h2>
            </div>
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold {getStatusBadgeClass(request.status)}">
                <span class="h-1.5 w-1.5 rounded-full {getStatusDotClass(request.status)}"></span>
                {statusLabel(request)}
              </span>
            </div>
          </div>

          <div class="mt-4 rounded-xl bg-muted/60 p-4">
            <LoanItemsList {request} allItems={$items} />
            <p class="mt-3 text-sm text-muted-foreground">อาจารย์ผู้รับทราบ: <b class="text-foreground">{teacherName(request)}</b></p>
            <p class="mt-1.5 text-base font-semibold text-foreground/80">กำหนดเวลาคืน: <b class="text-lg font-extrabold text-foreground">{formatDate(request.dueDate)}</b></p>
            {#if request.approvedAt}
              <p class="mt-1 text-sm text-emerald-800">อนุมัติเมื่อ: <b class="text-foreground">{formatDate(request.approvedAt)}</b></p>
            {/if}
            {#if request.note}<p class="mt-1 text-sm text-muted-foreground">หมายเหตุ: {request.note}</p>{/if}
            {#if (request.asset_tags || request.adminComment) && request.status !== 'rejected'}
              <div class="mt-3 rounded-lg bg-secondary border border-border p-3">
                <span class="text-xs font-bold text-info">หมายเลขเครื่อง / MAC Address:</span>
                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  {#each (request.asset_tags || request.adminComment || '').split(',').map((s) => s.trim()).filter(Boolean) as mac}
                    <span class="inline-flex items-center font-mono text-xs font-bold bg-card border border-input px-2.5 py-1 rounded-md text-foreground shadow-2xs">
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
              <form class="mt-4 space-y-4 rounded-xl border border-border bg-muted/40 p-4" on:submit|preventDefault={() => saveEditing(request)}>
                <div class="flex items-center justify-between gap-3">
                  <p class="text-sm font-bold text-foreground">แก้ไขคำขอ</p>
                  <button type="button" class="text-xs font-bold text-muted-foreground" on:click={() => editingId = ''}>ยกเลิก</button>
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
                    <p class="mt-1 text-xs font-semibold text-destructive">{editDueDateError}</p>
                  {/if}
                </label>
                <div>
                  <p class="font-semibold">จำนวนที่ต้องการ</p>
                  <div class="mt-2 space-y-2">
                    {#each requestItems(request) as itemOrId}
                      {@const itemId = typeof itemOrId === 'object' ? itemOrId.id : itemOrId}
                      {@const item = typeof itemOrId === 'object' ? itemOrId : $items.find((entry) => entry.id === itemId)}
                      <label class="flex items-center justify-between gap-3 text-sm">
                        <span>{item?.name || itemName(itemId)}</span>
                        <input class="w-20 rounded-lg border border-input bg-card p-2 text-center" type="number" min="1" max={Math.max(1, Number(item?.available) || 99)} bind:value={editForm.quantities[itemId]} />
                      </label>
                    {/each}
                  </div>
                </div>
                <label>หมายเหตุ <span class="font-normal text-muted-foreground">(ไม่บังคับ)</span>
                  <textarea bind:value={editForm.note} rows="3"></textarea>
                </label>
                {#if editError}<p class="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{editError}</p>{/if}
                <div class="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving || (!bypassTeacher && !editForm.teacher) || !editForm.dueDate || !editDueDateValid}>
                    {saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                  </Button>
                </div>
              </form>
            {:else}
              <button type="button" class="mt-4 inline-flex items-center gap-2 rounded-lg border border-input px-3 py-2 text-xs font-bold text-info hover:bg-muted" on:click={() => startEditing(request)}>
                <Pencil size={14}/>แก้ไขคำขอ
              </button>
              <button type="button" class="ml-2 inline-flex items-center gap-2 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-bold text-destructive hover:bg-destructive/10" on:click={() => cancelRequest(request)}>
                <X size={14}/>ยกเลิกคำขอ
              </button>
              <p class="mt-2 text-xs text-muted-foreground">แก้ไขหรือยกเลิกได้ก่อนขั้นตอนถัดไปจะรับคำขอ</p>
            {/if}
          {/if}

          {#if request.status === 'rejected' || request.status === 'cancelled'}
            <div class="mt-5 rounded-xl bg-destructive/10 p-4 text-sm font-semibold text-destructive">
              <div class="flex items-center gap-3">
                <X size={18}/> {request.status === 'cancelled' ? 'คำขอนี้ถูกยกเลิกแล้ว' : request.teacherComment ? 'อาจารย์ไม่อนุมัติคำขอนี้' : request.adminComment ? 'ผู้ดูแลไม่อนุมัติคำขอนี้' : 'คำขอนี้ไม่ผ่านการอนุมัติ'}
              </div>
              {#if request.teacherComment || request.adminComment}
                <p class="mt-2 pl-7 text-xs font-normal">เหตุผล: {request.teacherComment || request.adminComment}</p>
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
