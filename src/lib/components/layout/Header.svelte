<script>
  import { onMount, onDestroy } from 'svelte';
  import { fade, fly, scale } from 'svelte/transition';
  import {
    Bell,
    ChevronRight,
    Clock3,
    LogOut,
    Menu,
    Package,
    PackageCheck,
    Shield,
    User,
    UserRound,
    X,
  } from '@lucide/svelte';
  import { user, userType } from '../../stores.js';

  export let loanCount = 0;
  export let onOpenLoans = () => {};
  export let onLogout = () => {};
  export let canAdmin = false;
  export let canApprove = false;
  export let path = '/';

  let menuOpen = false;
  let profileOpen = false;
  let showProfileModal = false;
  let profileContainer = null;

  // Keep the current path as an explicit argument so Svelte invalidates these
  // class expressions after client-side navigation. Use uniform font-weight so
  // switching tabs never shifts nav link widths.
  const activeClass = (target, current) =>
    current === target
      ? 'bg-secondary text-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground';

  function roleTitle(type) {
    if (type === 'head') return 'หัวหน้าภาค (Head)';
    if (type === 'super_admin' || type === 'superadmin') return 'ผู้ดูแลระบบสูงสุด (Super Admin)';
    if (type === 'admin') return 'ผู้ดูแลระบบ (Admin)';
    if (type === 'teachers') return 'อาจารย์ (Teacher)';
    if (type === 'students') return 'นักศึกษา (Student)';
    if (type === 'staff') return 'เจ้าหน้าที่ (Staff)';
    return 'ผู้ใช้งานระบบ (User)';
  }

  function roleBadgeColor(type) {
    if (type === 'super_admin' || type === 'superadmin') return 'bg-amber-100 text-amber-800 border-amber-200';
    if (type === 'admin') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (type === 'teachers') return 'bg-blue-100 text-blue-800 border-blue-200';
    if (type === 'students') return 'bg-purple-100 text-purple-800 border-purple-200';
    return 'bg-muted text-muted-foreground border-border';
  }

  function formatDate(val) {
    if (!val) return '-';
    const d = new Date(val);
    return Number.isNaN(d.getTime())
      ? val
      : d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function handleClickOutside(event) {
    if (profileOpen && profileContainer && !profileContainer.contains(event.target)) {
      profileOpen = false;
    }
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      profileOpen = false;
      showProfileModal = false;
    }
  }

  onMount(() => {
    window.addEventListener('click', handleClickOutside);
    window.addEventListener('keydown', handleKeydown);
  });

  onDestroy(() => {
    window.removeEventListener('click', handleClickOutside);
    window.removeEventListener('keydown', handleKeydown);
  });
</script>

<header class="sticky top-0 z-50 border-b border-border bg-background/92 backdrop-blur-md shadow-[0_1px_12px_rgba(23,23,23,0.04)] transition-shadow">
  <div class="mx-auto max-w-7xl px-5 py-3.5 lg:px-8">
    <div class="flex items-center justify-between">
      <a class="flex items-center gap-3 transition-transform active:scale-[0.98]" href="/">
        <img src="/logocs.png" alt="CS KMITL Logo" class="h-9 w-9 shrink-0 object-contain" />
        <span class="text-xl font-bold tracking-tight text-foreground">borrowly<span class="text-clay">.</span></span>
      </a>

      <nav class="hidden items-center gap-1.5 text-sm font-semibold md:flex">
        <a class="rounded-lg px-3.5 py-1.5 transition-colors {activeClass('/catalog', path)}" href="/catalog">แคตตาล็อก</a>
        <a class="rounded-lg px-3.5 py-1.5 transition-colors {activeClass('/requests', path)}" href="/requests">คำขอยืม</a>
        {#if canApprove}
          <a class="rounded-lg px-3.5 py-1.5 transition-colors {activeClass('/approvals', path)}" href="/approvals">อนุมัติคำขอ</a>
        {/if}
        {#if canAdmin}
          <a class="rounded-lg px-3.5 py-1.5 transition-colors {activeClass('/admin', path)}" href="/admin">แอดมิน</a>
          <a class="rounded-lg px-3.5 py-1.5 transition-colors {activeClass('/admin/borrowed', path)}" href="/admin/borrowed">กำลังยืมอยู่</a>
        {/if}
      </nav>

      <div class="flex items-center gap-2">
        <button class="icon-btn hidden sm:inline-flex" aria-label="การแจ้งเตือน"><Bell size={19} /></button>

        <button class="loan-pill" on:click={onOpenLoans}>
          <Package size={17} />
          <span>รายการยืม</span>
          {#if loanCount}
            {#key loanCount}
              <b class="animate-badge-pop">{loanCount}</b>
            {/key}
          {/if}
        </button>

        <!-- Profile Button & Option Menu -->
        <div class="relative z-50" bind:this={profileContainer}>
          <button
            class="icon-btn {profileOpen ? 'border-ring ring-2 ring-ring/20' : ''}"
            aria-label="โปรไฟล์และตัวเลือกผู้ใช้งาน"
            title="โปรไฟล์และตัวเลือก"
            on:click|stopPropagation={() => (profileOpen = !profileOpen)}
          >
            <UserRound size={19} />
          </button>

          {#if profileOpen}
            <div
              transition:scale={{ start: 0.94, duration: 160 }}
              class="absolute right-0 top-[calc(100%+0.75rem)] z-[100] w-72 origin-top-right rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-xl backdrop-blur-md"
            >
              <!-- Profile Summary Card -->
              <div class="flex items-center gap-3 rounded-xl bg-muted/70 p-3 border border-border">
                <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-base shadow-xs">
                  {($user?.name || $user?.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-foreground">
                    {$user?.name || $user?.email || 'ผู้ใช้งาน'}
                  </p>
                  <p class="truncate text-xs text-muted-foreground">
                    {$user?.email || '-'}
                  </p>
                  <span class="mt-1 inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold {roleBadgeColor($userType)}">
                    {roleTitle($userType)}
                  </span>
                </div>
              </div>

              <!-- Options List -->
              <div class="mt-2 space-y-1">
                <!-- Option 1: View Profile Details -->
                <button
                  type="button"
                  class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition"
                  on:click={() => {
                    profileOpen = false;
                    showProfileModal = true;
                  }}
                >
                  <span class="flex items-center gap-2.5">
                    <User size={15} class="text-info" />
                    ข้อมูลโปรไฟล์
                  </span>
                  <ChevronRight size={13} class="text-muted-foreground" />
                </button>

                <!-- Option 2: My Loan Requests -->
                <a
                  href="/requests"
                  class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition"
                  on:click={() => (profileOpen = false)}
                >
                  <span class="flex items-center gap-2.5">
                    <Clock3 size={15} class="text-info" />
                    คำขอยืมของฉัน
                  </span>
                  <ChevronRight size={13} class="text-muted-foreground" />
                </a>

                <!-- Option 3: Approvals (Teacher or Admin) -->
                {#if canApprove}
                  <a
                    href="/approvals"
                    class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition"
                    on:click={() => (profileOpen = false)}
                  >
                    <span class="flex items-center gap-2.5">
                      <Package size={15} class="text-info" />
                      อนุมัติคำขอยืม
                    </span>
                    <ChevronRight size={13} class="text-muted-foreground" />
                  </a>
                {/if}

                <!-- Option 4: Admin Management (Superadmin) -->
                {#if canAdmin}
                  <a
                    href="/admin"
                    class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition"
                    on:click={() => (profileOpen = false)}
                  >
                    <span class="flex items-center gap-2.5">
                      <Shield size={15} class="text-info" />
                      ระบบผู้ดูแล (Admin)
                    </span>
                    <ChevronRight size={13} class="text-muted-foreground" />
                  </a>
                  <a
                    href="/admin/borrowed"
                    class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition"
                    on:click={() => (profileOpen = false)}
                  >
                    <span class="flex items-center gap-2.5">
                      <PackageCheck size={15} class="text-emerald-600" />
                      กำลังยืมอยู่ / รอรับคืน
                    </span>
                    <ChevronRight size={13} class="text-muted-foreground" />
                  </a>
                {/if}

                <div class="my-1.5 border-t border-border"></div>

                <!-- Option 5: Logout -->
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-destructive hover:bg-destructive/10 transition"
                  on:click={() => {
                    profileOpen = false;
                    onLogout();
                  }}
                >
                  <LogOut size={15} />
                  ออกจากระบบ
                </button>
              </div>
            </div>
          {/if}
        </div>

        <button class="icon-btn md:hidden" aria-label="เมนู" aria-expanded={menuOpen} on:click={() => (menuOpen = !menuOpen)}>
          <Menu size={19} />
        </button>
      </div>
    </div>

    {#if menuOpen}
      <nav class="mt-4 grid gap-1 border-t border-border pt-3 text-sm font-medium md:hidden">
        <a class="rounded-lg px-3 py-2 {activeClass('/catalog', path)} hover:bg-card" href="/catalog">แคตตาล็อก</a>
        <a class="rounded-lg px-3 py-2 {activeClass('/requests', path)} hover:bg-card" href="/requests">คำขอยืม</a>
        {#if canApprove}
          <a class="rounded-lg px-3 py-2 {activeClass('/approvals', path)} hover:bg-card" href="/approvals">อนุมัติคำขอ</a>
        {/if}
        {#if canAdmin}
          <a class="rounded-lg px-3 py-2 {activeClass('/admin', path)} hover:bg-card" href="/admin">แอดมิน</a>
          <a class="rounded-lg px-3 py-2 {activeClass('/admin/borrowed', path)} hover:bg-card" href="/admin/borrowed">กำลังยืมอยู่</a>
        {/if}
      </nav>
    {/if}
  </div>
</header>

<!-- Detailed Profile Modal -->
{#if showProfileModal}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
    <div class="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
      <div class="flex items-center justify-between border-b border-border pb-4">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-info">
            <User size={18} />
          </div>
          <div>
            <h3 class="text-lg font-bold text-foreground leading-tight">ข้อมูลโปรไฟล์</h3>
            <p class="text-xs text-muted-foreground">รายละเอียดบัญชีผู้ใช้งานของคุณ</p>
          </div>
        </div>
        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted transition"
          on:click={() => (showProfileModal = false)}
        >
          <X size={16} />
        </button>
      </div>

      <div class="mt-5 space-y-4">
        <!-- Avatar & Name banner -->
        <div class="flex items-center gap-4 rounded-2xl bg-muted/60 p-4 border border-border">
          <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground text-xl font-bold shadow-xs">
            {($user?.name || $user?.email || 'U').charAt(0).toUpperCase()}
          </div>
          <div class="min-w-0 flex-1">
            <h4 class="truncate text-base font-bold text-foreground">{$user?.name || $user?.email}</h4>
            <p class="truncate text-xs text-muted-foreground">{$user?.email}</p>
            <span class="mt-1.5 inline-block rounded-md border px-2.5 py-0.5 text-xs font-bold {roleBadgeColor($userType)}">
              {roleTitle($userType)}
            </span>
          </div>
        </div>

        <!-- Details List -->
        <div class="space-y-2.5 text-xs">
          <div class="flex justify-between rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border">
            <span class="font-medium text-muted-foreground">ชื่อ-นามสกุล</span>
            <span class="font-bold text-foreground">{$user?.name || '-'}</span>
          </div>

          <div class="flex justify-between rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border">
            <span class="font-medium text-muted-foreground">อีเมล</span>
            <span class="font-bold text-foreground">{$user?.email || '-'}</span>
          </div>

          <div class="flex justify-between rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border">
            <span class="font-medium text-muted-foreground">ชื่อผู้ใช้ (Username)</span>
            <span class="font-mono font-bold text-foreground">{$user?.username || '-'}</span>
          </div>

          <div class="flex justify-between rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border">
            <span class="font-medium text-muted-foreground">บทบาทในระบบ</span>
            <span class="font-bold text-info">{roleTitle($userType)}</span>
          </div>

          <div class="flex justify-between rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border">
            <span class="font-medium text-muted-foreground">รหัสผู้ใช้งาน (ID)</span>
            <span class="font-mono text-[11px] text-muted-foreground">{$user?.id || '-'}</span>
          </div>

          <div class="flex justify-between rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border">
            <span class="font-medium text-muted-foreground">วันที่สร้างบัญชี</span>
            <span class="font-bold text-foreground">{formatDate($user?.created)}</span>
          </div>
        </div>
      </div>

      <div class="mt-6 flex justify-end">
        <button
          type="button"
          class="rounded-xl border border-input bg-secondary px-5 py-2 text-xs font-bold text-secondary-foreground hover:bg-muted transition"
          on:click={() => (showProfileModal = false)}
        >
          ปิดหน้าต่าง
        </button>
      </div>
    </div>
  </div>
{/if}
