<script>
  import { Check, X } from '@lucide/svelte';
  import { Button } from '#lib/components/ui';
  import { LoanItemsList, LoanStepper } from '#lib/components/loans';
  import { items as mockItems } from '../../mock-data.js';
  import { formatDateTime } from '../../csv.js';
  import { formatPickupSchedule, PICKUP_LOCATION } from '../../pickup.js';
  import { getStatusBadgeClass, getStatusDotClass } from '../../status.js';

  let {
    request,
    allItems = [],
    teachersList = [],
    currentUser = null,
    isTeacherUser = false,
    editingQuantitiesId = '',
    editQuantities = $bindable({}),
    quantityError = '',
    savingQuantities = false,
    rejectingId = '',
    rejectComment = $bindable(''),
    rejectError = '',
    onStartQuantityEditing = () => {},
    onCancelQuantityEditing = () => {},
    onSaveQuantityEditing = () => {},
    onStartReject = () => {},
    onCancelReject = () => {},
    onConfirmReject = () => {},
    onApprove = () => {},
  } = $props();

  const labels = {
    pending_teacher: 'รอ อจ. รับทราบ',
    pending_caretaker: 'รอคนดูแลอนุมัติ',
    approved: 'อนุมัติแล้ว',
    returned: 'คืนแล้ว',
    rejected: 'ไม่อนุมัติ',
    cancelled: 'ยกเลิกแล้ว',
  };

  function itemName(id) {
    return allItems.find((item) => item.id === id)?.name || mockItems.find((item) => item.id === id)?.name || id;
  }

  function statusLabel(req) {
    if (req.status === 'rejected' && req.teacherComment) return 'อาจารย์ไม่อนุมัติ';
    if (req.status === 'rejected' && req.adminComment) return 'ผู้ดูแลไม่อนุมัติ';
    return labels[req.status] || req.status;
  }

  function teacherName(req) {
    const t = req.expand?.teacher;
    if (t?.name && t?.email) return `${t.name} (${t.email})`;
    if (t?.name) return t.name;
    if (t?.email) return t.email;
    const found = teachersList.find((entry) => entry.id === req.teacher);
    if (found?.name && found?.email) return `${found.name} (${found.email})`;
    if (found?.name) return found.name;
    if (found?.email) return found.email;
    return req.teacher || 'ไม่ระบุอาจารย์';
  }

  function requestItems(req) {
    return req.expand?.items || req.items || req.itemIds || [];
  }
</script>

<article class="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
  <div class="flex flex-col justify-between gap-4 md:flex-row md:items-start">
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="font-bold text-foreground">คำขอของ {request.borrowerName}</h2>
        <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold {getStatusBadgeClass(request.status)}">
          <span class="h-1.5 w-1.5 rounded-full {getStatusDotClass(request.status)}"></span>
          {statusLabel(request)}
        </span>
      </div>

      <LoanItemsList {request} {allItems} />
      <LoanStepper {request} />
      {#if request.pickup_date && request.pickup_slot}
        <p class="text-sm text-muted-foreground pt-1">
          เวลานัดรับที่เสนอ: <b class="text-foreground">{formatPickupSchedule(request)}</b> ({PICKUP_LOCATION})
        </p>
      {/if}
      <p class="break-words pt-1 text-sm text-muted-foreground">
        กำหนดเวลาคืน: <b class="text-foreground">{formatDateTime(request.dueDate)}</b> · อีเมล: {request.email}
      </p>
      {#if request.approvedAt}
        <p class="text-sm text-emerald-800">
          อนุมัติเมื่อ: <b>{formatDateTime(request.approvedAt)}</b>
        </p>
      {/if}
      <p class="text-xs text-muted-foreground">ผู้ส่งคำขอ: {request.expand?.requester?.name || request.borrowerName || '-'}</p>
      {#if (request.status === 'approved' || request.status === 'returned') && (request.caretaker || request.approved_by)}
        <p class="text-sm text-emerald-800">
          อนุมัติโดย: <b>{request.expand?.caretaker?.name || request.expand?.approved_by?.name || request.expand?.caretaker?.email || request.caretaker}</b>
        </p>
      {/if}
      {#if request.returnedAt}
        <p class="text-sm text-teal-800">
          คืนของเมื่อ: <b>{formatDateTime(request.returnedAt)}</b>
        </p>
      {/if}
      <p class="text-sm text-muted-foreground flex flex-wrap items-center gap-1.5">
        <span>อาจารย์ผู้รับทราบ / ขออนุมัติ:</span>
        <span class="inline-flex items-center rounded-md bg-secondary px-2.5 py-0.5 text-xs font-bold text-primary border border-border">
          {teacherName(request)}
        </span>
      </p>
      <p class="text-xs text-muted-foreground">
        ส่งคำขอเมื่อ: {formatDateTime(request.created)}
      </p>

      {#if request.note}
        <p class="text-sm text-foreground/80 bg-muted/60 p-2.5 rounded-lg border border-border">
          <b>หมายเหตุจากผู้ยืม:</b> {request.note}
        </p>
      {/if}

      {#if request.teacherComment}
        <p class="rounded-lg bg-muted/40 border border-border px-3 py-2 text-sm text-muted-foreground">
          <b>ความเห็นจากอาจารย์:</b> {request.teacherComment}
        </p>
      {/if}
      {#if request.status === 'rejected' && request.adminComment}
        <p class="rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive">
          <b>เหตุผลที่ไม่อนุมัติ (ผู้ดูแล):</b> {request.adminComment}
        </p>
      {/if}
      {#if request.asset_tags || (request.status !== 'rejected' && request.adminComment)}
        <div class="rounded-lg bg-secondary/70 border border-border px-3 py-2 text-sm text-primary">
          <span class="text-xs font-bold text-info">หมายเลขเครื่อง / เลขครุภัณฑ์ / MAC Address:</span>
          <div class="mt-1 flex flex-wrap items-center gap-1.5">
            {#each (request.asset_tags || (request.status !== 'rejected' ? request.adminComment : '') || '').split(',').map((s) => s.trim()).filter(Boolean) as mac}
              <span class="inline-flex items-center font-mono text-xs font-bold bg-card border border-input px-2.5 py-1 rounded-md text-foreground shadow-2xs">
                {mac}
              </span>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    {#if isTeacherUser && request.teacher === currentUser?.id && request.status === 'pending_teacher'}
      <div class="flex flex-wrap gap-2 self-start">
        <Button variant="outline" size="sm" on:click={() => onStartQuantityEditing(request)}>
          <Check size={15} /> แก้จำนวน
        </Button>
        <Button variant="outline" size="sm" on:click={() => onStartReject(request)}>
          <X size={15} /> ไม่รับทราบ
        </Button>
        <Button size="sm" on:click={() => onApprove(request)}>
          <Check size={15} /> รับทราบ
        </Button>
      </div>
    {/if}
  </div>

  {#if editingQuantitiesId === request.id}
    <div class="mt-4 rounded-xl border border-border bg-muted/40 p-4">
      <p class="text-sm font-bold text-foreground">แก้ไขจำนวนที่ขอยืม</p>
      <div class="mt-3 grid gap-2 md:grid-cols-2">
        {#each requestItems(request) as itemOrId}
          {@const itemId = typeof itemOrId === 'object' ? itemOrId.id : itemOrId}
          {@const item = typeof itemOrId === 'object' ? itemOrId : allItems.find((entry) => entry.id === itemId)}
          <label class="flex min-w-0 items-center justify-between gap-3 rounded-lg bg-card p-2 text-sm">
            <span class="min-w-0 truncate">{item?.name || itemName(itemId)}</span>
            <input
              class="w-20 shrink-0 rounded-lg border border-input bg-card p-2 text-center"
              type="number"
              min="1"
              max={Math.max(1, Number(item?.available) || 99)}
              bind:value={editQuantities[itemId]}
            />
          </label>
        {/each}
      </div>
      {#if quantityError}<p class="mt-2 text-xs text-destructive">{quantityError}</p>{/if}
      <div class="mt-3 flex gap-2">
        <Button variant="outline" size="sm" on:click={onCancelQuantityEditing}>ยกเลิก</Button>
        <Button size="sm" disabled={savingQuantities} on:click={() => onSaveQuantityEditing(request)}>
          {savingQuantities ? 'กำลังบันทึก...' : 'บันทึกจำนวน'}
        </Button>
      </div>
    </div>
  {/if}

  {#if rejectingId === request.id}
    <div class="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
      <label class="text-sm font-bold text-foreground">
        เหตุผลที่ไม่รับทราบ
        <textarea
          bind:value={rejectComment}
          rows="2"
          required
          placeholder="ระบุเหตุผลให้ผู้ขอยืมทราบอย่างชัดเจน"
          class="mt-1 w-full rounded-lg border border-destructive/40 bg-card p-2.5 text-sm"
        ></textarea>
      </label>
      {#if rejectError}
        <p class="mt-1 text-xs text-destructive">{rejectError}</p>
      {/if}
      <div class="mt-3 flex gap-2">
        <Button variant="outline" size="sm" on:click={onCancelReject}>ยกเลิก</Button>
        <Button size="sm" on:click={() => onConfirmReject(request)}>
          <X size={15} /> ยืนยันไม่รับทราบ
        </Button>
      </div>
    </div>
  {/if}
</article>
