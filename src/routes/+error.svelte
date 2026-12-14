<script>
  import { page } from '$app/state';
  import { AlertTriangle, ArrowLeft, FileQuestion, Home, LockKeyhole, RotateCw, ShieldAlert } from '@lucide/svelte';

  let status = $derived(page.status || 500);
  let errorCode = $derived(page.error?.code || '');
  let errorMessage = $derived(page.error?.message || '');
  let requestId = $derived(page.error?.requestId || '');

  let meta = $derived.by(() => {
    if (status === 404) {
      return {
        title: 'ไม่พบหน้านี้',
        subtitle: 'หน้าเว็บที่คุณค้นหาอาจถูกย้าย ลบ หรือไม่มีอยู่ในระบบ',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
        iconBg: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    }
    if (status === 403) {
      return {
        title: 'ไม่มีสิทธิ์เข้าถึงหน้านี้',
        subtitle: 'บัญชีของคุณไม่ได้รับอนุญาตให้เข้าถึงทรัพยากรนี้',
        badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
        iconBg: 'bg-destructive/10 text-destructive border-destructive/30',
      };
    }
    if (status === 401) {
      return {
        title: 'กรุณาเข้าสู่ระบบ',
        subtitle: 'เซสชันการเข้าสู่ระบบอาจหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
        badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
        iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    }
    if (status >= 500) {
      return {
        title: 'เกิดข้อผิดพลาดภายในระบบ',
        subtitle: 'ระบบไม่สามารถดำเนินการตามคำขอได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
        badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
        iconBg: 'bg-destructive/10 text-destructive border-destructive/30',
      };
    }
    return {
      title: 'ไม่สามารถดำเนินการได้',
      subtitle: 'เกิดข้อผิดพลาดในการโหลดข้อมูลหรือประมวลผลคำขอ',
      badgeClass: 'border-border bg-muted text-muted-foreground',
      iconBg: 'bg-muted text-muted-foreground border-border',
    };
  });

  function goBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  }

  function retry() {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }
</script>

<main class="mx-auto grid min-h-[calc(100dvh-10rem)] max-w-2xl place-items-center px-5 py-16">
  <section
    class="w-full rounded-3xl border border-border bg-card p-8 text-center text-card-foreground shadow-sm sm:p-10"
    aria-labelledby="error-title"
  >
    <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border {meta.iconBg}">
      {#if status === 404}
        <FileQuestion size={26} />
      {:else if status === 403}
        <ShieldAlert size={26} />
      {:else if status === 401}
        <LockKeyhole size={26} />
      {:else}
        <AlertTriangle size={26} />
      {/if}
    </div>

    <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
      <span class="inline-flex items-center rounded-full border px-3 py-1 font-mono text-xs font-semibold {meta.badgeClass}">
        HTTP {status}
      </span>
      {#if errorCode}
        <span class="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 font-mono text-xs font-medium text-muted-foreground">
          {errorCode}
        </span>
      {/if}
    </div>

    <h1 id="error-title" class="mt-4 text-2xl font-bold text-foreground sm:text-3xl">
      {meta.title}
    </h1>
    <p class="mt-2 text-sm text-muted-foreground">
      {meta.subtitle}
    </p>

    {#if errorMessage && errorMessage !== meta.title}
      <div class="mt-5 rounded-xl border border-border bg-muted/60 px-4 py-3 text-left text-xs text-muted-foreground">
        <p class="font-semibold text-foreground">รายละเอียด</p>
        <p class="mt-1 break-words">{errorMessage}</p>
      </div>
    {/if}

    {#if requestId}
      <p class="mt-4 font-mono text-[11px] text-muted-foreground">
        Request ID: <span class="select-all font-semibold text-foreground">{requestId}</span>
      </p>
    {/if}

    <div class="mt-8 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
      <a class="btn primary md sm:w-auto" href="/">
        <Home size={16} />
        กลับหน้าแรก
      </a>
      <button type="button" class="btn outline md sm:w-auto" onclick={goBack}>
        <ArrowLeft size={16} />
        ย้อนกลับ
      </button>
      <button type="button" class="btn outline md sm:w-auto" onclick={retry}>
        <RotateCw size={16} />
        ลองใหม่
      </button>
    </div>
  </section>
</main>
