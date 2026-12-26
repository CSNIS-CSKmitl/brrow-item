<script>
  import { fade, fly, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { ArrowRight, CalendarClock, CalendarDays, Check, Clock, MapPin, Trash2, X } from '@lucide/svelte';
  import { Button } from '#lib/components/ui';
  import { canAdmin } from '../../stores.js';
  import {
    PICKUP_LOCATION,
    MORNING_SLOTS,
    AFTERNOON_SLOTS,
    getTodayBangkokDateStr,
    getNowBangkokDateTimeLocalStr,
    getNextWeekdayDateStr,
    isWeekday,
    isValidPickupDate,
    isValidDueDate,
    formatPickupSchedule,
  } from '../../pickup.js';
  export let selectedItems = [];
  export let open = false;
  export let onClose = () => {};
  export let onSubmit = () => {};
  export let onRemove = () => {};
  export let onClearAll = () => {};
  export let borrowerName = '';
  export let borrowerEmail = '';
  export let teachers = [];
  export let isTeacher = false;
  export let userRole = '';
  let teacherId = '';
  let dueDate = '';
  let note = '';
  let quantities = {};
  let pickupDate = getNextWeekdayDateStr();
  let pickupSlot = '';
  let pickupNote = '';
  $: todayBangkok = getTodayBangkokDateStr();
  let minDueDate = getNowBangkokDateTimeLocalStr();
  $: if (open) {
    minDueDate = getNowBangkokDateTimeLocalStr();
  }
  $: dueDateValid = isValidDueDate(dueDate);
  $: dueDateError =
    dueDate && !dueDateValid
      ? 'ไม่สามารถเลือกวันหรือเวลาคืนในอดีตได้'
      : '';
  $: pickupDateValid = isValidPickupDate(pickupDate, todayBangkok);
  $: pickupDateError =
    pickupDate && !isWeekday(pickupDate)
      ? 'กรุณาเลือกเฉพาะวันทำการ (วันจันทร์–วันศุกร์) เท่านั้น'
      : pickupDate && !pickupDateValid
        ? 'ไม่สามารถเลือกวันที่ผ่านมาแล้วได้'
        : '';
  $: pickupSummary = pickupDateValid && pickupSlot
    ? formatPickupSchedule({ pickup_date: pickupDate, pickup_slot: pickupSlot })
    : '';

  $: quantities = Object.fromEntries(selectedItems.map((item) => [item.id, Math.min(Math.max(1, Number(quantities[item.id]) || 1), Math.max(1, Number(item.available) || 1))]));

  function changeQuantity(item, value) {
    const max = Math.max(1, Number(item.available) || 1);
    quantities = { ...quantities, [item.id]: Math.min(max, Math.max(1, Number(value) || 1)) };
  }
</script>

<svelte:window on:keydown={(e) => { if (open && e.key === 'Escape') onClose(); }} />

{#if open}
  <button
    type="button"
    transition:fade={{ duration: 180 }}
    class="fixed inset-0 z-[60] cursor-default bg-ink/30 backdrop-blur-[2px]"
    aria-label="ปิดหน้าส่งคำขอยืม"
    on:click={onClose}
  ></button>
  <div
    role="dialog"
    aria-modal="true"
    aria-label="ยืนยันการยืมของ"
    transition:fly={{ x: 420, duration: 260, opacity: 1, easing: cubicOut }}
    class="fixed right-0 top-0 z-[70] flex h-full w-full max-w-md flex-col bg-background text-foreground shadow-2xl"
  >
    <div class="flex items-center justify-between border-b border-border px-4 py-4 sm:px-6 sm:py-5">
      <div>
        <p class="text-xs font-semibold text-info">ยืนยันการยืม</p>
        <h2 class="mt-1 text-xl font-bold text-foreground">รายการของที่เลือก</h2>
      </div>
      <button class="icon-btn" on:click={onClose}><X size={20}/></button>
    </div>
    <div class="flex-1 overflow-y-auto p-4 sm:p-6">
      {#if selectedItems.length === 0}
        <div class="rounded-xl border border-dashed border-border bg-card py-10 text-center text-sm text-muted-foreground">
          ยังไม่มีรายการอุปกรณ์ที่เลือก
        </div>
      {:else}
        {#if selectedItems.length > 1}
          <div class="mb-2.5 flex items-center justify-between text-xs text-muted-foreground">
            <span>เลือกไว้ {selectedItems.length} รายการ</span>
            <button
              type="button"
              class="inline-flex items-center gap-1 font-semibold text-destructive hover:opacity-80 hover:underline transition"
              on:click={onClearAll}
            >
              <Trash2 size={13} /> ล้างทั้งหมด
            </button>
          </div>
        {/if}
        <div class="space-y-3">
          {#each selectedItems as item (item.id)}
            <div
              transition:slide={{ duration: 180 }}
              class="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 text-card-foreground transition hover:border-input"
            >
              <img src={item.image} alt={item.name} loading="lazy" decoding="async" class="h-12 w-12 shrink-0 rounded-lg border border-border bg-muted object-contain p-0.5"/>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-foreground" title={item.name}>{item.name}</p>
                <p class="text-xs text-muted-foreground">{item.category}</p>
              </div>
              <div class="flex w-full shrink-0 items-center justify-end gap-1.5 border-t border-border/60 pt-2 sm:ml-auto sm:w-auto sm:border-t-0 sm:pt-0">
                <button type="button" class="grid h-9 w-9 place-items-center rounded-md border border-input bg-card hover:bg-muted active:scale-95 transition sm:h-7 sm:w-7" on:click={() => changeQuantity(item, (quantities[item.id] || 1) - 1)}>-</button>
                <input class="h-9 w-12 rounded-md border border-input bg-card text-center font-mono text-sm sm:h-7 sm:w-11" type="number" min="1" max={Math.max(1, Number(item.available) || 1)} value={quantities[item.id] || 1} on:change={(event) => changeQuantity(item, event.currentTarget.value)} />
                <button type="button" class="grid h-9 w-9 place-items-center rounded-md border border-input bg-card hover:bg-muted active:scale-95 transition sm:h-7 sm:w-7" on:click={() => changeQuantity(item, (quantities[item.id] || 1) + 1)}>+</button>
                {#if $canAdmin}
                  <span class="text-xs text-muted-foreground">/ {Math.max(0, Number(item.available) || 0)}</span>
                {/if}
                <button
                  type="button"
                  class="ml-1 grid h-9 w-9 place-items-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 active:scale-95 transition sm:h-7 sm:w-7"
                  aria-label="ลบ {item.name} ออกจากรายการ"
                  title="ลบออกจากรายการ"
                  on:click={() => onRemove(item)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
      <div class="my-6 h-px bg-border"></div>
      <div class="space-y-4">
        <div class="rounded-xl border border-border bg-muted/60 px-4 py-3">
          <p class="text-[11px] font-bold text-muted-foreground">ผู้ขอยืมจากบัญชี</p>
          <p class="mt-1 text-sm font-bold text-foreground">{borrowerName}</p>
          <p class="mt-1 text-xs text-muted-foreground">{borrowerEmail}</p>
        </div>

        {#if isTeacher}
          <div class="rounded-xl border border-border bg-secondary px-4 py-3 text-sm text-primary">
            <b>
              {#if userRole === 'head'}
                บัญชีหัวหน้าสาขา (Head)
              {:else if userRole === 'super_admin' || userRole === 'superadmin' || $canAdmin}
                บัญชีผู้ดูแลระบบ (Super Admin)
              {:else if userRole === 'staff'}
                บัญชีเจ้าหน้าที่ / บุคลากร
              {:else}
                บัญชีอาจารย์
              {/if}
            </b>
            <p class="mt-1 text-xs text-muted-foreground">คำขอจะส่งตรงถึงผู้ดูแลระบบ (Caretaker / Superadmin) เพื่อรอการอนุมัติ โดยไม่ต้องเลือกอาจารย์ผู้รับทราบ</p>
          </div>
        {:else}
          <label>
            เลือกอาจารย์ผู้รับทราบ <span class="text-destructive">*</span>
            <select bind:value={teacherId} required class="mt-1 w-full rounded-lg border border-input p-2.5 text-sm bg-card">
              <option value="">-- เลือกอาจารย์ผู้รับทราบคำขอ --</option>
              {#each teachers as teacher}
                <option value={teacher.id}>{teacher.name ? `${teacher.name}${teacher.email ? ` (${teacher.email})` : ''}` : (teacher.email || teacher.id)}</option>
              {/each}
            </select>
            <p class="mt-1 text-xs text-muted-foreground">คำขอจะถูกส่งให้อาจารย์กดรับทราบก่อน จึงจะส่งต่อให้ผู้ดูแล (Caretaker) อนุมัติ</p>
          </label>
        {/if}

        <div class="rounded-xl border border-border bg-muted/40 p-3.5 space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p class="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <CalendarClock size={15} class="text-info" />
                วันและเวลานัดรับอุปกรณ์ <span class="text-destructive">*</span>
              </p>
              <p class="mt-0.5 text-xs text-muted-foreground">เลือกวันทำการ (จันทร์–ศุกร์) และช่วงเวลา Slot 15 นาที</p>
            </div>
            <span class="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              <MapPin size={11} />
              {PICKUP_LOCATION}
            </span>
          </div>

          <label class="block">
            <span class="text-xs font-semibold text-muted-foreground">1. วันที่นัดรับ (จันทร์–ศุกร์)</span>
            <input
              type="date"
              min={todayBangkok}
              bind:value={pickupDate}
              class="mt-1 w-full rounded-lg border bg-card px-3 py-2 text-sm {pickupDateError ? 'border-destructive' : 'border-input'}"
            />
            {#if pickupDateError}
              <p class="mt-1 text-xs font-semibold text-destructive">{pickupDateError}</p>
            {/if}
          </label>

          <div class="space-y-2.5">
            <span class="block text-xs font-semibold text-muted-foreground">2. ช่วงเวลาที่สะดวกรับ (Slot 15 นาที)</span>

            <div>
              <p class="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                <Clock size={12} /> ช่วงเช้า (09:00 – 12:00 น.)
              </p>
              <div class="grid grid-cols-3 gap-1.5">
                {#each MORNING_SLOTS as slot}
                  {@const selected = pickupSlot === slot}
                  <button
                    type="button"
                    on:click={() => (pickupSlot = slot)}
                    class="min-h-9 rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold transition {selected
                      ? 'border-info bg-info text-white shadow-xs'
                      : 'border-border bg-card text-foreground hover:border-info/60 hover:bg-muted/70'}"
                  >
                    {slot}
                  </button>
                {/each}
              </div>
            </div>

            <div>
              <p class="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                <Clock size={12} /> ช่วงบ่าย (13:00 – 16:00 น.)
              </p>
              <div class="grid grid-cols-3 gap-1.5">
                {#each AFTERNOON_SLOTS as slot}
                  {@const selected = pickupSlot === slot}
                  <button
                    type="button"
                    on:click={() => (pickupSlot = slot)}
                    class="min-h-9 rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold transition {selected
                      ? 'border-info bg-info text-white shadow-xs'
                      : 'border-border bg-card text-foreground hover:border-info/60 hover:bg-muted/70'}"
                  >
                    {slot}
                  </button>
                {/each}
              </div>
            </div>
          </div>

          {#if pickupSummary}
            <div transition:slide={{ duration: 150 }} class="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Check size={14} class="shrink-0" />
              <span>นัดรับ: {pickupSummary}</span>
            </div>
          {/if}

          <label class="block">
            <span class="text-xs font-semibold text-muted-foreground">หมายเหตุการรับของ <span class="font-normal">(ไม่บังคับ)</span></span>
            <input
              type="text"
              bind:value={pickupNote}
              placeholder="เช่น จะให้เพื่อนมารับแทน หรือ สะดวกช่วงต้นชั่วโมง"
              class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-xs"
            />
          </label>
        </div>

        <label>
          วันและเวลาที่ต้องการคืน <span class="text-destructive">*</span>
          <div class="relative mt-2">
            <CalendarDays class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={17}/>
            <input
              class="!mt-0 w-full rounded-lg border bg-card py-2.5 pr-2.5 pl-10 text-sm {dueDateError ? 'border-destructive' : 'border-input'}"
              type="datetime-local"
              min={minDueDate}
              bind:value={dueDate}
              required
            />
          </div>
          {#if dueDateError}
            <p class="mt-1 text-xs font-semibold text-destructive">{dueDateError}</p>
          {/if}
        </label>

        <label>
          หมายเหตุ <span class="font-normal text-muted-foreground">(ไม่บังคับ)</span>
          <textarea bind:value={note} rows="3" placeholder="ระบุเหตุผลหรือรายละเอียดเพิ่มเติม" class="mt-1 w-full rounded-lg border border-input bg-card p-2.5 text-sm"></textarea>
        </label>
      </div>
    </div>
    <div class="border-t border-border bg-card p-4 sm:p-6">
      <div class="[&_.btn.lg]:!mt-0 [&_.btn.lg]:!w-full">
        <Button
          size="lg"
          disabled={selectedItems.length === 0 || !borrowerName || !borrowerEmail || (!isTeacher && !teacherId) || !dueDate || !dueDateValid || !pickupDateValid || !pickupSlot}
          on:click={() => onSubmit({ dueDate, note, teacher: isTeacher ? '' : teacherId, quantities, pickup_date: pickupDate, pickup_slot: pickupSlot, pickup_note: pickupNote })}
        >
          {isTeacher ? 'ส่งคำขอถึงผู้ดูแล (รออนุมัติ)' : 'ส่งคำขอยืม (ให้อาจารย์รับทราบ)'} <ArrowRight size={17}/>
        </Button>
      </div>
    </div>
  </div>
{/if}
