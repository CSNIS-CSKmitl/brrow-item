<script>
  import {
    RefreshCw,
    AlertTriangle,
    Radio,
    Trophy,
    CheckCircle2,
    Package,
    ClipboardList,
    Clock,
    PackageCheck,
  } from "@lucide/svelte";
  import { TIME_RANGES } from "../../admin-stats.js";
  import { formatDateTime } from "../../csv.js";
  import AdminStatCard from "./AdminStatCard.svelte";
  import AdminStatsTrendCard from "./AdminStatsTrendCard.svelte";

  let {
    stats = {},
    selectedRange = "all",
    activeFilter = "all",
    loading = false,
    error = "",
    lastUpdated = "",
    isRealtime = false,
    onRangeChange = () => {},
    onDrilldown = () => {},
    onRefresh = () => {},
  } = $props();

  let rangeLabel = $derived(
    TIME_RANGES.find((entry) => entry.value === selectedRange)?.label ||
      "ทั้งหมด",
  );
  let itemCount = $derived(Number(stats.items) || 0);
  let availableUnits = $derived(Number(stats.availableUnits) || 0);
  let totalUnits = $derived(Number(stats.totalUnits) || 0);
  let borrowedUnits = $derived(Number(stats.borrowedUnits) || 0);
  let currentlyBorrowed = $derived(Number(stats.currentlyBorrowed) || 0);
  let pendingCount = $derived(Number(stats.pending) || 0);
  let overdueRequests = $derived(Number(stats.overdue) || 0);
  let returnedCount = $derived(Number(stats.returned) || 0);
  let totalRequests = $derived(Number(stats.totalRequests) || 0);
  let borrowerCount = $derived(Number(stats.borrowers) || 0);
  let popularEquipment = $derived(stats.popularEquipment || null);
  let onTimeReturnRate = $derived(stats.onTimeReturnRate ?? null);
  let onTimeCount = $derived(Number(stats.onTimeCount) || 0);
  let evaluatedReturnCount = $derived(Number(stats.evaluatedReturnCount) || 0);
  let safeTrend = $derived(Array.isArray(stats.trend) ? stats.trend : []);
  let maxTrend = $derived(
    Math.max(1, ...safeTrend.map((entry) => Number(entry.count) || 0)),
  );
  let trendTotal = $derived(
    safeTrend.reduce((sum, entry) => sum + (Number(entry.count) || 0), 0),
  );
  let availabilityRate = $derived(
    totalUnits ? Math.round((availableUnits / totalUnits) * 100) : 0,
  );

  function chooseFilter(filter) {
    onDrilldown(activeFilter === filter && filter !== "all" ? "all" : filter);
  }
</script>

<section
  class="mb-8 overflow-hidden rounded-3xl border border-border bg-muted/40 shadow-sm"
  aria-label="ภาพรวมสถิติการยืมคืน"
>
  <header
    class="flex flex-col gap-4 border-b border-border bg-card p-5 lg:flex-row lg:items-center lg:justify-between"
  >
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-lg font-bold text-foreground">ภาพรวมการยืม–คืน</h2>
        <span
          class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold {isRealtime
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-border bg-muted text-muted-foreground'}"
        >
          <Radio size={12} />
          {isRealtime ? "เชื่อมต่อแบบเรียลไทม์" : "ข้อมูลล่าสุด"}
        </span>
      </div>
      <p class="mt-1 text-xs text-muted-foreground">
        {lastUpdated
          ? `อัปเดต ${formatDateTime(lastUpdated)}`
          : "กำลังเตรียมข้อมูล"} · ช่วงเวลา {rangeLabel}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <div
        class="flex max-w-full flex-nowrap overflow-x-auto rounded-xl bg-secondary p-1 sm:flex-wrap"
        role="group"
        aria-label="เลือกช่วงเวลา"
      >
        {#each TIME_RANGES as range}
          <button
            type="button"
            class="min-h-8 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition {selectedRange ===
            range.value
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-card'}"
            aria-pressed={selectedRange === range.value}
            onclick={() => onRangeChange(range.value)}>{range.label}</button
          >
        {/each}
      </div>
      <button
        type="button"
        class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-input bg-card px-3 text-xs font-bold text-foreground hover:bg-muted disabled:opacity-50"
        disabled={loading}
        onclick={onRefresh}
        ><RefreshCw size={14} class={loading ? "animate-spin" : ""} /> รีเฟรช</button
      >
    </div>
  </header>

  {#if loading && !lastUpdated}
    <div
      class="grid gap-4 p-5 sm:p-6 sm:grid-cols-2 xl:grid-cols-4"
      aria-busy="true"
      aria-label="กำลังโหลดสถิติ"
    >
      {#each Array(4) as _}
        <div class="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-3">
          <div class="flex items-center justify-between">
            <div class="h-3.5 w-24 animate-pulse rounded bg-muted"></div>
            <div class="h-9 w-9 animate-pulse rounded-xl bg-muted"></div>
          </div>
          <div class="h-9 w-16 animate-pulse rounded bg-muted"></div>
          <div class="h-3 w-36 animate-pulse rounded bg-muted/70"></div>
        </div>
      {/each}
    </div>
  {:else if error}
    <div
      class="m-5 flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div class="flex items-start gap-2.5">
        <AlertTriangle size={18} class="mt-0.5 shrink-0" />
        <div>
          <p class="text-sm font-bold">โหลดสถิติไม่สำเร็จ</p>
          <p class="text-xs">{error}</p>
        </div>
      </div>
      <button
        type="button"
        class="self-start rounded-lg bg-destructive px-3 py-2 text-xs font-bold text-destructive-foreground"
        onclick={onRefresh}>ลองใหม่</button
      >
    </div>
  {:else}
    <div class="grid gap-4 p-5 sm:p-6 sm:grid-cols-2 xl:grid-cols-4">
      <AdminStatCard
        label="คำขอทั้งหมด"
        value={totalRequests}
        subtitle={`จากผู้ยืมทั้งหมด ${borrowerCount} คน`}
        active={activeFilter === "all"}
        onclick={() => chooseFilter("all")}
      >
        {#snippet icon()}
          <ClipboardList size={18} />
        {/snippet}
      </AdminStatCard>

      <AdminStatCard
        label="รอการอนุมัติ"
        value={pendingCount}
        subtitle="รายการที่ต้องดำเนินการตรวจสอบ"
        active={activeFilter === "pending_all" || activeFilter === "pending"}
        activeClass="border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/20"
        labelClass="text-amber-700"
        valueClass="text-amber-800"
        iconClass="bg-amber-50 text-amber-600"
        onclick={() => chooseFilter("pending_all")}
      >
        {#snippet icon()}
          <Clock size={18} />
        {/snippet}
      </AdminStatCard>

      <AdminStatCard
        label="กำลังยืม"
        value={currentlyBorrowed}
        subtitle={`อุปกรณ์ถูกยืมรวม ${borrowedUnits} ชิ้น`}
        active={activeFilter === "approved"}
        activeClass="border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/20"
        labelClass="text-emerald-700"
        valueClass="text-emerald-800"
        iconClass="bg-emerald-50 text-emerald-600"
        onclick={() => chooseFilter("approved")}
      >
        {#snippet icon()}
          <PackageCheck size={18} />
        {/snippet}
      </AdminStatCard>

      <AdminStatCard
        label="เกินกำหนดคืน"
        value={overdueRequests}
        subtitle="รายการที่ต้องติดตามส่งคืน"
        active={activeFilter === "overdue"}
        activeClass="border-destructive ring-2 ring-destructive/20 bg-destructive/10"
        labelClass="text-destructive"
        valueClass="text-destructive"
        iconClass="bg-destructive/10 text-destructive"
        onclick={() => chooseFilter("overdue")}
      >
        {#snippet icon()}
          <AlertTriangle size={18} />
        {/snippet}
      </AdminStatCard>
    </div>

    <div
      class="grid gap-4 border-t border-border p-4 sm:p-5 lg:grid-cols-[1.35fr_1fr]"
    >
      <AdminStatsTrendCard
        trend={safeTrend}
        {trendTotal}
        {maxTrend}
        {rangeLabel}
      />

      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div class="rounded-2xl border border-border bg-card p-4 text-card-foreground">
          <div class="flex items-center gap-2 text-info">
            <Package size={17} />
            <p class="text-xs font-bold">อุปกรณ์พร้อมยืม</p>
          </div>
          <div class="mt-2 flex items-end justify-between">
            <p class="text-2xl font-bold text-foreground">
              {availableUnits}<span class="text-sm font-medium text-muted-foreground"
                >/{totalUnits} ชิ้น</span
              >
            </p>
            <span class="text-xs font-bold text-success"
              >{availabilityRate}%</span
            >
          </div>
          <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div
              class="h-full rounded-full bg-success"
              style="width: {availabilityRate}%"
            ></div>
          </div>
          <p class="mt-2 text-xs text-muted-foreground">ทั้งหมด {itemCount} รายการ</p>
        </div>
        <div class="rounded-2xl border border-border bg-card p-4 text-card-foreground">
          <div class="flex items-center gap-2 text-warning">
            <Trophy size={17} />
            <p class="text-xs font-bold">อุปกรณ์ยอดนิยม</p>
          </div>
          {#if popularEquipment}<p
              class="mt-2 truncate text-base font-bold text-foreground"
              title={popularEquipment.name}
            >
              {popularEquipment.name}
            </p>
            <p class="text-xs text-muted-foreground">
              ถูกขอยืม {popularEquipment.count} ครั้ง
            </p>{:else}<p class="mt-2 text-sm text-muted-foreground">
              ยังไม่มีข้อมูล
            </p>{/if}
        </div>
        <button
          type="button"
          class="rounded-2xl border border-border bg-card p-4 text-left text-card-foreground transition hover:border-teal-400 {activeFilter ===
          'returned'
            ? 'ring-2 ring-teal-500/15'
            : ''}"
          onclick={() => chooseFilter("returned")}
          ><div class="flex items-center gap-2 text-teal-700">
            <CheckCircle2 size={17} />
            <p class="text-xs font-bold">การคืนตรงเวลา</p>
          </div>
          <p class="mt-2 text-2xl font-bold text-foreground">
            {onTimeReturnRate === null ? "—" : `${onTimeReturnRate}%`}
          </p>
          <p class="text-xs text-muted-foreground">
            ตรงเวลา {onTimeCount}/{evaluatedReturnCount} · คืนแล้ว {returnedCount}
          </p></button
        >
      </div>
    </div>
  {/if}
</section>
