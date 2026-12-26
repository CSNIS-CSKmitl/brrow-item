<script>
  import { slide } from 'svelte/transition';
  import { Check, Download, PackageCheck, PackageOpen, RotateCcw, X } from '@lucide/svelte';
  import { Button } from '#lib/components/ui';
  import { LoanItemsList, LoanStepper } from '#lib/components/loans';
  import { CaretakerPickupPanel } from '#lib/components/pickup';
  import { formatDateTime } from '../../csv.js';
  import { getStatusBadgeClass, getStatusDotClass } from '../../status.js';
  import { isRequestOverdue, isActivelyBorrowed } from '../../admin-stats.js';

  let {
    requests = [],
    allItems = [],
    rangeRequestsCount = 0,
    returnedRequestsCount = 0,
    borrowedRequestsCount = 0,
    requestFilter = 'all',
    hasLoadedRequests = false,
    statsLoading = false,
    approvingId = '',
    approveComment = $bindable(''),
    approveError = '',
    rejectingId = '',
    rejectComment = $bindable(''),
    rejectError = '',
    returningId = '',
    onSelectFilter = () => {},
    onExportSingle = () => {},
    onReloadRequests = async () => {},
    onStartApprove = () => {},
    onCancelApprove = () => {},
    onConfirmApprove = () => {},
    onStartReject = () => {},
    onCancelReject = () => {},
    onConfirmReject = () => {},
    onRequestReturn = () => {},
  } = $props();

  const labels = {
    pending_teacher: 'รอ อจ. รับทราบ',
    pending_caretaker: 'รอเจ้าหน้าที่รับทราบ',
    approved: 'เจ้าหน้าที่บันทึกข้อมูลการยืมอุปกรณ์',
    returned: 'คืนแล้ว',
    rejected: 'ของหมด',
  };

  function statusLabel(request) {
    if (request.status === 'rejected' && request.teacherComment) return 'อาจารย์ไม่รับทราบ';
    if (request.status === 'rejected' && request.adminComment) return 'ของหมด';
    return labels[request.status] || request.status;
  }

  function emptyMessage(filter) {
    switch (filter) {
      case 'pending':
        return 'ขณะนี้ไม่มีคำขอที่รอเจ้าหน้าที่รับทราบ';
      case 'pending_teacher':
        return 'ขณะนี้ไม่มีคำขอที่รออาจารย์รับทราบ';
      case 'pending_pickup':
        return 'ขณะนี้ไม่มีคำขอที่รอนัดรับหรือรอรับอุปกรณ์';
      case 'approved':
        return 'ไม่มีรายการที่อยู่ระหว่างการยืมในขณะนี้';
      case 'overdue':
        return 'ไม่มีรายการที่เกินกำหนดคืน';
      case 'returned':
        return 'ยังไม่มีรายการที่ส่งคืนแล้ว';
      case 'rejected':
        return 'ไม่มีรายการที่ของหมด';
      default:
        return 'ยังไม่มีประวัติคำขอยืมในระบบ';
    }
  }
</script>

<div class="space-y-4">
  {#if !hasLoadedRequests && statsLoading}
    <div class="space-y-4" aria-busy="true" aria-label="กำลังโหลดรายการคำขอ">
      {#each Array(3) as _}
        <div class="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-2">
              <div class="h-5 w-48 animate-pulse rounded bg-muted"></div>
              <div class="h-3.5 w-64 animate-pulse rounded bg-muted/70"></div>
            </div>
            <div class="h-8 w-24 animate-pulse rounded-lg bg-muted"></div>
          </div>
          <div class="mt-4 h-20 animate-pulse rounded-xl bg-muted/60"></div>
        </div>
      {/each}
    </div>
  {:else if requests.length === 0}
    <div class="rounded-2xl border border-dashed border-border bg-card py-14 px-6 text-center shadow-2xs">
      <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-info">
        <PackageOpen size={24} />
      </div>
      <p class="text-base font-bold text-foreground">ไม่มีคำขอในหมวดหมู่นี้</p>
      <p class="mt-1 text-xs text-muted-foreground">{emptyMessage(requestFilter)}</p>
      {#if rangeRequestsCount > 0}
        <div class="mt-5 flex flex-wrap justify-center gap-2">
          {#if requestFilter !== 'all'}
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl border border-input bg-muted/60 px-4 py-2 text-xs font-bold text-foreground hover:bg-muted transition"
              onclick={() => onSelectFilter('all')}
            >
              ดูคำขอทั้งหมด ({rangeRequestsCount})
            </button>
          {/if}
          {#if borrowedRequestsCount > 0}
            <a
              href="/admin/borrowed"
              class="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition"
            >
              <PackageCheck size={14} />
              ดูรายการกำลังยืมอยู่ ({borrowedRequestsCount})
            </a>
          {/if}
          {#if returnedRequestsCount > 0 && requestFilter !== 'returned'}
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 transition"
              onclick={() => onSelectFilter('returned')}
            >
              ดูรายการคืนแล้ว ({returnedRequestsCount})
            </button>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  {#each requests as request (request.id)}
    <article class="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
      <div class="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-bold text-foreground">คำขอของ {request.borrowerName}</h2>
              <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold {getStatusBadgeClass(request.status)}">
                <span class="h-1.5 w-1.5 rounded-full {getStatusDotClass(request.status)}"></span>
                {statusLabel(request)}
              </span>
              {#if isRequestOverdue(request)}
                <span class="inline-flex items-center rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-xs font-bold text-destructive">
                  เกินกำหนดคืน
                </span>
              {/if}
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted transition shadow-xs"
              title="ดาวน์โหลดคำขอนี้เป็นไฟล์ CSV"
              onclick={() => onExportSingle(request)}
            >
              <Download size={13} class="text-info" /> Export CSV
            </button>
          </div>

          <LoanItemsList {request} {allItems} />
          <LoanStepper {request} />
          <p class="pt-1.5 text-sm font-semibold text-foreground/80 sm:text-base">
            กำหนดเวลาคืน: <b class="text-base font-extrabold text-foreground sm:text-lg">{formatDateTime(request.dueDate)}</b>
          </p>
          <p class="break-words text-sm text-muted-foreground">อีเมล: {request.email}</p>
          <p class="text-sm text-muted-foreground">ผู้ส่งคำขอ: {request.expand?.requester?.name || request.borrowerName || '-'}</p>

          {#if request.note}
            <p class="text-base text-foreground/85 bg-muted/60 p-3 rounded-lg border border-border">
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
              <b>หมายเหตุจากเจ้าหน้าที่ (ของหมด):</b> {request.adminComment}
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

          <CaretakerPickupPanel
            {request}
            canManage={true}
            onUpdated={onReloadRequests}
          />
        </div>

        {#if request.status === 'pending_teacher'}
          <div class="self-start rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-2xs">
            <span class="font-bold">⏳ รออาจารย์รับทราบก่อน</span>
            <p class="mt-0.5 text-[11px] text-amber-700">คำขอนี้ยังต้องรออาจารย์รับทราบ ผู้ดูแลยังไม่สามารถอนุมัติได้</p>
          </div>
        {:else if request.status === 'pending_caretaker'}
          <div class="flex w-full flex-wrap gap-2.5 self-start md:w-auto">
            <button
              type="button"
              class="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-2.5 text-sm font-bold text-destructive-foreground shadow-sm transition hover:opacity-90 active:scale-[0.98] sm:flex-none sm:px-5 sm:py-3 sm:text-base"
              onclick={() => onStartReject(request)}
            >
              <X size={18} /> ของหมด
            </button>
            <button
              type="button"
              class="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] sm:flex-none sm:px-6 sm:py-3 sm:text-base"
              onclick={() => onStartApprove(request)}
            >
              <Check size={18} /> เจ้าหน้าที่รับทราบ
            </button>
          </div>
        {:else if isActivelyBorrowed(request)}
          <div class="flex flex-wrap gap-2 self-start">
            <Button
              variant="outline"
              size="sm"
              disabled={!!returningId}
              on:click={() => onRequestReturn(request)}
            >
              <RotateCcw size={15} />
              {returningId === request.id ? 'กำลังบันทึก...' : 'คืนของแล้ว'}
            </Button>
          </div>
        {/if}
      </div>

      {#if approvingId === request.id}
        <div transition:slide={{ duration: 200 }} class="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <label class="text-sm font-bold text-foreground">
            หมายเลข MAC Address (หากมีหลายเครื่อง ให้คั่นด้วยเครื่องหมายจุลภาค ,)
            <textarea
              bind:value={approveComment}
              rows="2"
              placeholder="ระบุหมายเลข MAC Address เช่น 00:1A:2B:3C:4D:5E, AA:BB:CC:DD:EE:FF"
              class="mt-1 w-full rounded-lg border border-input bg-card p-2.5 text-sm font-mono"
            ></textarea>
          </label>
          {#if approveError}
            <p class="mt-1 text-xs text-destructive">{approveError}</p>
          {/if}
          <div class="mt-3 flex gap-2">
            <Button variant="outline" size="sm" on:click={onCancelApprove}>ยกเลิก</Button>
            <Button size="sm" on:click={() => onConfirmApprove(request)}>
              <Check size={15} /> ยืนยันเจ้าหน้าที่รับทราบ
            </Button>
          </div>
        </div>
      {/if}

      {#if rejectingId === request.id}
        <div transition:slide={{ duration: 200 }} class="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <label class="text-sm font-bold text-foreground">
            หมายเหตุเพิ่มเติม (ของหมด)
            <textarea
              bind:value={rejectComment}
              rows="2"
              placeholder="ระบุรายละเอียดเพิ่มเติม เช่น ของหมดชั่วคราว (ค่าเริ่มต้น: ของหมด)"
              class="mt-1 w-full rounded-lg border border-destructive/40 bg-card p-2.5 text-sm"
            ></textarea>
          </label>
          {#if rejectError}
            <p class="mt-1 text-xs text-destructive">{rejectError}</p>
          {/if}
          <div class="mt-3 flex gap-2">
            <Button variant="outline" size="sm" on:click={onCancelReject}>ยกเลิก</Button>
            <Button size="sm" on:click={() => onConfirmReject(request)}>
              <X size={15} /> ยืนยันของหมด
            </Button>
          </div>
        </div>
      {/if}
    </article>
  {/each}
</div>
