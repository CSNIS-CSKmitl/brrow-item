<script>
  import { formatDateTime } from '../../csv.js';
  export let request;

  $: isRejected = request?.status === 'rejected';
  $: isCancelled = request?.status === 'cancelled';
  $: isPickedUp = request?.pickup_status === 'picked_up';

  // 0: ส่งคำขอ, 1: อจ. รับทราบ, 2: ผู้ดูแลอนุมัติ, 3: รับอุปกรณ์, 4: คืนแล้ว
  $: currentStep = (() => {
    if (request?.status === 'pending_teacher') return 1;
    if (request?.status === 'pending_caretaker') return 2;
    if (request?.status === 'approved') return isPickedUp ? 4 : 3;
    if (request?.status === 'returned') return 5;
    if (isRejected) return request?.teacherComment ? 1 : 2;
    return 1;
  })();

  $: nextActionText = (() => {
    if (isRejected) {
      return request?.teacherComment ? 'อาจารย์ไม่อนุมัติคำขอนี้' : 'ผู้ดูแลไม่อนุมัติคำขอนี้';
    }
    if (isCancelled) return 'ผู้ยืมยกเลิกคำขอแล้ว';
    if (request?.status === 'pending_teacher') return 'รออาจารย์ที่ปรึกษากดรับทราบคำขอ';
    if (request?.status === 'pending_caretaker') return 'รอผู้ดูแลตรวจสอบจำนวนและกดอนุมัติ';
    if (request?.status === 'approved' && request?.pickup_status === 'pending_caretaker_confirm') {
      return 'ผู้ยืมเสนอเวลารับแล้ว — รอผู้ดูแลยืนยันเวลา';
    }
    if (request?.status === 'approved' && request?.pickup_status === 'confirmed') {
      return 'ยืนยันเวลานัดรับแล้ว — รอผู้ยืมมารับอุปกรณ์และผู้ดูแลกดบันทึกรับของ';
    }
    if (request?.status === 'approved' && request?.pickup_status === 'reschedule_requested') {
      return 'ขอเปลี่ยนเวลานัดรับ — รอผู้ยืมเลือกวันและเวลาใหม่';
    }
    if (request?.status === 'approved' && !isPickedUp) {
      return 'อนุมัติแล้ว — รอผู้ยืมเลือกวันและเวลานัดรับอุปกรณ์';
    }
    if (request?.status === 'approved' && isPickedUp) {
      return 'กำลังยืมอยู่ — รอผู้ยืมนำมาคืนและผู้ดูแลกดยืนยันรับคืน';
    }
    if (request?.status === 'returned') return 'คืนอุปกรณ์เรียบร้อยแล้ว';
    return '-';
  })();

  const steps = [
    'ส่งคำขอยืมอุปกรณ์',
    'อาจารย์รับทราบและอนุมัติ',
    'เจ้าหน้าที่ผู้รับทราบการยืมอุปกรณ์',
    'รับอุปกรณ์เรียบร้อย',
    'คืนอุปกรณ์แล้ว',
  ];

  $: stepSubtexts = [
    request?.created ? formatDateTime(request.created) : '',
    request?.expand?.teacher?.name || request?.expand?.teacher?.email || '',
    request?.approvedAt ? formatDateTime(request.approvedAt) : '',
    request?.picked_up_at ? formatDateTime(request.picked_up_at) : (request?.pickup_confirmed_at ? formatDateTime(request.pickup_confirmed_at) : ''),
    request?.returnedAt ? formatDateTime(request.returnedAt) : '',
  ];
</script>

<div class="mt-3 border-t border-border pt-3">
  <div class="flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-1">
    {#each steps as label, idx}
      {@const done = idx < currentStep && !isRejected && !isCancelled}
      {@const active = idx === currentStep}
      <div class="flex min-w-0 flex-1 items-start gap-2 md:items-center md:gap-1.5">
        <div class="flex min-w-0 flex-row items-start gap-2.5 md:w-full md:flex-col md:items-center md:gap-1">
          <span
            class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-medium tabular-nums md:mt-0
              {isRejected && active
                ? 'bg-destructive text-destructive-foreground'
                : isCancelled && active
                  ? 'bg-muted-foreground text-background'
                  : done
                    ? 'bg-success text-white'
                    : active
                      ? 'bg-warning text-white'
                      : 'bg-muted text-muted-foreground'}"
          >
            {done ? '✓' : idx + 1}
          </span>
          <div class="flex min-w-0 flex-col md:items-center">
            <span
              class="text-xs leading-snug md:text-center {active ? 'font-medium text-foreground' : 'text-muted-foreground'}"
            >
              {label}
            </span>
            {#if stepSubtexts[idx]}
              <span class="break-words font-mono text-[11px] leading-snug tabular-nums text-muted-foreground md:text-center">
                {stepSubtexts[idx]}
              </span>
            {/if}
          </div>
        </div>
        {#if idx < steps.length - 1}
          <div class="mt-2.5 hidden h-px flex-1 md:block {done ? 'bg-success' : 'bg-border'}"></div>
        {/if}
      </div>
    {/each}
  </div>

  <p class="mt-3 text-xs text-muted-foreground">
    สถานะถัดไป: <span class="font-medium text-foreground">{nextActionText}</span>
  </p>
</div>
