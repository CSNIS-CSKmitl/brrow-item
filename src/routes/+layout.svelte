<script>
  import '../app.css';
  import { version } from '$app/env';
  import { onNavigate } from '$app/navigation';
  import { onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import { CheckCircle2, AlertCircle, X } from '@lucide/svelte';
  import { page } from '$app/state';
  import { Header, AnnouncementCenter, InvalidRolePage, UnauthorizedPage } from '#lib/components/layout';
  import { LoanPanel } from '#lib/components/loans';
  import { LegalConsent } from '#lib/components/legal';
  import { initGlobalUiFeedback } from '#lib/ui-feedback';
  import {
    canBypassTeacherApproval,
    getUserRoles,
    hasInvalidRoleConfiguration,
  } from '../lib/roles.js';
  import {
    user,
    canAdmin,
    canApprove,
    selectedItems,
    panelOpen,
    teachers,
    userType,
    toastMessage,
    toggleItem,
    submitLoan,
    handleLogout,
    stopRealtime,
  } from '../lib/stores.js';

  let { data, children } = $props();

  $effect(() => initGlobalUiFeedback((msg) => toastMessage.set({ type: 'error', text: msg })));

  let path = $derived(page.url.pathname.replace(/\/$/, '') || '/');
  let isPublicPath = $derived(['/login', '/privacy', '/terms'].includes(path));
  let isInvalidRole = $derived(
    Boolean(
      $user &&
        !isPublicPath &&
        (data?.roleInvalid || hasInvalidRoleConfiguration($user)),
    ),
  );
  let toastTimer = null;

  $effect(() => {
    if ($toastMessage?.text) {
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastMessage.set({ type: '', text: '' });
      }, 3200);
    }
  });

  onNavigate((navigation) => {
    if (typeof document === 'undefined' || !document.startViewTransition) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (navigation.from?.url.pathname === navigation.to?.url.pathname) return;

    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });

  onDestroy(() => {
    if (toastTimer) clearTimeout(toastTimer);
    void stopRealtime();
  });
</script>

<svelte:head>
  <title>Borrowly — ยืมของได้ง่าย ๆ</title>
</svelte:head>
<AnnouncementCenter />

<div class="flex min-h-screen flex-col">
  {#if $user && path !== '/login' && !isInvalidRole}
    <Header
      loanCount={$selectedItems.length}
      onOpenLoans={() => ($panelOpen = true)}
      onLogout={handleLogout}
      canAdmin={$canAdmin}
      canApprove={$canApprove}
      {path}
    />
  {/if}

  <div class="flex-1">
    {#if isInvalidRole}
      <InvalidRolePage
        user={$user}
        roles={getUserRoles($user)}
        onLogout={handleLogout}
      />
    {:else if data?.guardFailed}
      <UnauthorizedPage message={data.guardMessage} />
    {:else}
      {#key path}
        <div class="animate-fade-in-up">
          {@render children?.()}
        </div>
      {/key}
    {/if}
  </div>

  {#if $user && path !== '/login' && !isInvalidRole}
    <LoanPanel
      selectedItems={$selectedItems}
      teachers={$teachers}
      isTeacher={canBypassTeacherApproval($user)}
      userRole={$userType}
      borrowerName={$user?.name || $user?.email || ''}
      borrowerEmail={$user?.email || ''}
      bind:open={$panelOpen}
      onClose={() => ($panelOpen = false)}
      onRemove={toggleItem}
      onClearAll={() => {
        selectedItems.set([]);
        toastMessage.set({ type: 'success', text: 'ล้างรายการอุปกรณ์ที่เลือกทั้งหมดแล้ว' });
      }}
      onSubmit={submitLoan}
    />
  {/if}

  <footer class="border-t border-border bg-background px-4 py-3 text-center text-[11px] text-muted-foreground sm:px-5">
    <span>© {new Date().getFullYear()} · <a href="https://github.com/techasit5415" target="_blank" rel="noopener noreferrer" class="hover:text-foreground hover:underline">นาย เตชสิทธิ์ วาณิชภัทรกุล</a> · <span class="font-mono tabular-nums" title="Semantic Versioning: MAJOR.MINOR.PATCH">v{version}</span></span>
    <nav aria-label="นโยบายและข้อกำหนด" class="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-0">
      <a href="/privacy" class="inline-flex min-h-9 items-center underline underline-offset-4 hover:text-foreground">นโยบายความเป็นส่วนตัว</a>
      <a href="/terms" class="inline-flex min-h-9 items-center underline underline-offset-4 hover:text-foreground">ข้อกำหนดการใช้งาน</a>
    </nav>
  </footer>
  <LegalConsent userId={$user?.id ?? null} enabled={!['/privacy', '/terms'].includes(path)} />

  {#if $toastMessage?.text}
    <div
      transition:fly={{ y: -24, duration: 200 }}
      role="status"
      aria-live="polite"
      class="fixed top-4 left-1/2 -translate-x-1/2 z-[120] flex w-[calc(100%-2rem)] max-w-md items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium {$toastMessage.type === 'error'
        ? 'border-destructive/30 bg-card text-destructive'
        : 'border-border bg-card text-foreground'}"
    >
      {#if $toastMessage.type === 'error'}
        <AlertCircle size={17} strokeWidth={1.5} class="shrink-0 text-destructive" />
      {:else}
        <CheckCircle2 size={17} strokeWidth={1.5} class="shrink-0 text-success" />
      {/if}
      <span class="flex-1">{$toastMessage.text}</span>
      <button
        type="button"
        class="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        aria-label="ปิดการแจ้งเตือน"
        onclick={() => toastMessage.set({ type: '', text: '' })}
      >
        <X size={14} strokeWidth={1.5} />
      </button>
    </div>
  {/if}
</div>
