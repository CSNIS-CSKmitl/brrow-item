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

  function roleDotColor(type) {
    if (type === 'super_admin' || type === 'superadmin') return 'bg-amber-500';
    if (type === 'admin') return 'bg-emerald-500';
    if (type === 'teachers') return 'bg-blue-500';
    if (type === 'students') return 'bg-muted-foreground';
    return 'bg-muted-foreground';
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

<header class="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm">
  <div class="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
    <div class="flex items-center justify-between gap-3">
      <a class="flex shrink-0 items-center gap-2.5" href="/">
        <img src="/logocs.png" alt="CS KMITL Logo" class="h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8" />
        <span class="text-base font-medium tracking-[-0.02em] text-foreground sm:text-lg">borrowly</span>
      </a>

      <nav class="hidden items-center gap-1 text-sm font-medium lg:flex">
        <a class="whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors {activeClass('/catalog', path)}" href="/catalog">แคตตาล็อก</a>
        <a class="whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors {activeClass('/requests', path)}" href="/requests">คำขอยืม</a>
        {#if canApprove}
          <a class="whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors {activeClass('/approvals', path)}" href="/approvals">อนุมัติคำขอ</a>
        {/if}
        {#if canAdmin}
          <a class="whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors {activeClass('/admin', path)}" href="/admin">แอดมิน</a>
          <a class="whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors {activeClass('/admin/borrowed', path)}" href="/admin/borrowed">กำลังยืมอยู่</a>
        {/if}
      </nav>

      <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button class="icon-btn hidden sm:inline-flex" aria-label="การแจ้งเตือน"><Bell size={17} strokeWidth={1.5} /></button>

        <button class="loan-pill" aria-label="เปิดรายการยืม" on:click={onOpenLoans}>
          <Package size={16} strokeWidth={1.5} />
          <span class="hidden min-[430px]:inline">รายการยืม</span>
          {#if loanCount}
            {#key loanCount}
              <b class="animate-badge-pop">{loanCount}</b>
            {/key}
          {/if}
        </button>

        <!-- Profile Button & Option Menu -->
        <div class="relative z-50" bind:this={profileContainer}>
          <button
            class="icon-btn {profileOpen ? 'border-ring text-foreground bg-raised' : ''}"
            aria-label="โปรไฟล์และตัวเลือกผู้ใช้งาน"
            title="โปรไฟล์และตัวเลือก"
            on:click|stopPropagation={() => (profileOpen = !profileOpen)}
          >
            <UserRound size={17} strokeWidth={1.5} />
          </button>

          {#if profileOpen}
            <div
              transition:scale={{ start: 0.96, duration: 150 }}
              class="absolute right-0 top-[calc(100%+0.5rem)] z-[100] w-[min(17rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
            >
              <!-- Profile Summary -->
              <div class="border-b border-border px-4 py-3">
                <p class="truncate text-sm font-medium text-foreground">
                  {$user?.name || $user?.email || 'ผู้ใช้งาน'}
                </p>
                <p class="truncate text-xs text-muted-foreground">
                  {$user?.email || '-'}
                </p>
                <p class="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span class="inline-block h-1.5 w-1.5 shrink-0 rounded-full {roleDotColor($userType)}"></span>
                  <span class="truncate">{roleTitle($userType)}</span>
                </p>
              </div>

              <!-- Options List -->
              <div class="p-1.5">
                <button
                  type="button"
                  class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground/85 hover:bg-muted hover:text-foreground transition-colors"
                  on:click={() => {
                    profileOpen = false;
                    showProfileModal = true;
                  }}
                >
                  <span class="flex items-center gap-2">
                    <User size={15} strokeWidth={1.5} class="text-muted-foreground" />
                    ข้อมูลโปรไฟล์
                  </span>
                  <ChevronRight size={13} strokeWidth={1.5} class="text-muted-foreground" />
                </button>

                <a
                  href="/requests"
                  class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground/85 hover:bg-muted hover:text-foreground transition-colors"
                  on:click={() => (profileOpen = false)}
                >
                  <span class="flex items-center gap-2">
                    <Clock3 size={15} strokeWidth={1.5} class="text-muted-foreground" />
                    คำขอยืมของฉัน
                  </span>
                  <ChevronRight size={13} strokeWidth={1.5} class="text-muted-foreground" />
                </a>

                {#if canApprove}
                  <a
                    href="/approvals"
                    class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground/85 hover:bg-muted hover:text-foreground transition-colors"
                    on:click={() => (profileOpen = false)}
                  >
                    <span class="flex items-center gap-2">
                      <Package size={15} strokeWidth={1.5} class="text-muted-foreground" />
                      อนุมัติคำขอยืม
                    </span>
                    <ChevronRight size={13} strokeWidth={1.5} class="text-muted-foreground" />
                  </a>
                {/if}

                {#if canAdmin}
                  <a
                    href="/admin"
                    class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground/85 hover:bg-muted hover:text-foreground transition-colors"
                    on:click={() => (profileOpen = false)}
                  >
                    <span class="flex items-center gap-2">
                      <Shield size={15} strokeWidth={1.5} class="text-muted-foreground" />
                      ระบบผู้ดูแล (Admin)
                    </span>
                    <ChevronRight size={13} strokeWidth={1.5} class="text-muted-foreground" />
                  </a>
                  <a
                    href="/admin/borrowed"
                    class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground/85 hover:bg-muted hover:text-foreground transition-colors"
                    on:click={() => (profileOpen = false)}
                  >
                    <span class="flex items-center gap-2">
                      <PackageCheck size={15} strokeWidth={1.5} class="text-muted-foreground" />
                      กำลังยืมอยู่ / รอรับคืน
                    </span>
                    <ChevronRight size={13} strokeWidth={1.5} class="text-muted-foreground" />
                  </a>
                {/if}

                <div class="my-1 border-t border-border"></div>

                <button
                  type="button"
                  class="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors"
                  on:click={() => {
                    profileOpen = false;
                    onLogout();
                  }}
                >
                  <LogOut size={15} strokeWidth={1.5} />
                  ออกจากระบบ
                </button>
              </div>
            </div>
          {/if}
        </div>

        <div class="lg:hidden">
          <button class="icon-btn" aria-label="เมนู" aria-expanded={menuOpen} on:click={() => (menuOpen = !menuOpen)}>
            <Menu size={17} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>

    {#if menuOpen}
      <nav class="mt-3 grid gap-1 border-t border-border pt-3 text-sm font-medium lg:hidden">
        <a class="flex min-h-10 items-center rounded-lg px-3 py-2 {activeClass('/catalog', path)}" href="/catalog" on:click={() => (menuOpen = false)}>แคตตาล็อก</a>
        <a class="flex min-h-10 items-center rounded-lg px-3 py-2 {activeClass('/requests', path)}" href="/requests" on:click={() => (menuOpen = false)}>คำขอยืม</a>
        {#if canApprove}
          <a class="flex min-h-10 items-center rounded-lg px-3 py-2 {activeClass('/approvals', path)}" href="/approvals" on:click={() => (menuOpen = false)}>อนุมัติคำขอ</a>
        {/if}
        {#if canAdmin}
          <a class="flex min-h-10 items-center rounded-lg px-3 py-2 {activeClass('/admin', path)}" href="/admin" on:click={() => (menuOpen = false)}>แอดมิน</a>
          <a class="flex min-h-10 items-center rounded-lg px-3 py-2 {activeClass('/admin/borrowed', path)}" href="/admin/borrowed" on:click={() => (menuOpen = false)}>กำลังยืมอยู่</a>
        {/if}
      </nav>
    {/if}
  </div>
</header>

<!-- Detailed Profile Modal -->
{#if showProfileModal}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
    <div class="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground">
      <div class="flex items-center justify-between border-b border-border px-5 py-4">
        <div class="flex items-center gap-2">
          <User size={18} strokeWidth={1.5} class="text-muted-foreground" />
          <h3 class="text-base font-medium tracking-[-0.02em] text-foreground">ข้อมูลโปรไฟล์</h3>
        </div>
        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          aria-label="ปิดหน้าต่าง"
          on:click={() => (showProfileModal = false)}
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>

      <div class="px-5 py-4">
        <div class="border-b border-border pb-4">
          <h4 class="truncate text-lg font-medium tracking-[-0.02em] text-foreground">{$user?.name || $user?.email}</h4>
          <p class="mt-0.5 truncate text-xs text-muted-foreground">{$user?.email}</p>
          <p class="mt-2 flex items-center gap-1.5 text-xs text-foreground">
            <span class="inline-block h-1.5 w-1.5 rounded-full {roleDotColor($userType)}"></span>
            {roleTitle($userType)}
          </p>
        </div>

        <dl class="divide-y divide-border text-xs">
          <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <dt class="shrink-0 text-muted-foreground">ชื่อ-นามสกุล</dt>
            <dd class="break-words font-medium text-foreground sm:text-right">{$user?.name || '-'}</dd>
          </div>
          <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <dt class="shrink-0 text-muted-foreground">อีเมล</dt>
            <dd class="break-all font-medium text-foreground sm:text-right">{$user?.email || '-'}</dd>
          </div>
          <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <dt class="shrink-0 text-muted-foreground">ชื่อผู้ใช้ (Username)</dt>
            <dd class="break-all font-mono text-foreground sm:text-right">{$user?.username || '-'}</dd>
          </div>
          <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <dt class="shrink-0 text-muted-foreground">บทบาทในระบบ</dt>
            <dd class="font-medium text-foreground sm:text-right">{roleTitle($userType)}</dd>
          </div>
          <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <dt class="shrink-0 text-muted-foreground">รหัสผู้ใช้งาน (ID)</dt>
            <dd class="break-all font-mono text-[11px] tabular-nums text-muted-foreground sm:text-right">{$user?.id || '-'}</dd>
          </div>
          <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <dt class="shrink-0 text-muted-foreground">วันที่สร้างบัญชี</dt>
            <dd class="font-medium tabular-nums text-foreground sm:text-right">{formatDate($user?.created)}</dd>
          </div>
        </dl>
      </div>

      <div class="flex justify-end border-t border-border px-5 py-3">
        <button
          type="button"
          class="rounded-lg border border-border bg-secondary px-4 py-1.5 text-xs font-medium text-secondary-foreground hover:bg-muted transition-colors"
          on:click={() => (showProfileModal = false)}
        >
          ปิดหน้าต่าง
        </button>
      </div>
    </div>
  </div>
{/if}
