<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { ArrowRight, LockKeyhole, Package } from '@lucide/svelte';
  import { Button } from '#lib/components/ui';

  import { login, loginWithOIDC } from '../../lib/pocketbase.js';
  import { extractErrorMessage } from '../../lib/error.js';
  import { loadAll } from '../../lib/stores.js';

  let identity = '';
  let password = '';
  let error = '';

  function getRedirectTarget() {
    const raw = page.url.searchParams.get('redirect') || '/';
    return raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') && !raw.startsWith('/login') ? raw : '/';
  }

  async function handleSubmit() {
    error = '';
    try {
      await login(identity, password);
      await loadAll({ force: true });
      await goto(getRedirectTarget(), { replaceState: true });
    } catch (e) {
      const status = Number(e?.status || 0);
      error =
        status >= 500
          ? extractErrorMessage(e, 'ไม่สามารถเชื่อมต่อระบบเข้าสู่ระบบได้ กรุณาลองใหม่')
          : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
    }
  }

  async function handleOIDC() {
    error = '';
    // Open the window in the click gesture before PocketBase awaits network
    // requests. Browsers may block a popup opened later by the SDK.
    const authWindow = window.open('about:blank', '_blank', 'popup,width=600,height=700');
    if (!authWindow) {
      error = 'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ OIDC กรุณาอนุญาตป๊อปอัปสำหรับ req.cskmitl.com';
      return;
    }

    try {
      await loginWithOIDC(authWindow);
      await loadAll({ force: true });
      await goto(getRedirectTarget(), { replaceState: true });
    } catch (e) {
      authWindow.close();
      error = extractErrorMessage(e, 'ไม่สามารถเข้าสู่ระบบด้วย OIDC ได้');
    }
  }
</script>
<main class="grid min-h-[calc(100dvh-5rem)] place-items-center bg-muted/50 px-4 py-8 sm:px-5 sm:py-12">
  <div class="w-full max-w-md rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-soft sm:p-8">
    <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
      <Package size={24} />
    </div>
    <h1 class="mt-5 text-center text-2xl font-bold text-foreground">เข้าสู่ระบบ Borrowly</h1>
    <p class="mt-2 text-center text-sm text-muted-foreground">เข้าสู่ระบบด้วยบัญชี Google (@kmitl.ac.th)</p>
    <button
      type="button"
      class="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-input bg-card px-4 py-3 text-sm font-bold text-accent hover:bg-muted"
      on:click={handleOIDC}
    >
      <ArrowRight size={17} /> Login with Google
    </button>
    <div class="my-6 flex items-center gap-3 text-xs text-muted-foreground">
      <span class="h-px flex-1 bg-border"></span>หรือเข้าสู่ระบบแบบเดิม<span class="h-px flex-1 bg-border"></span>
    </div>
    <form class="space-y-4" on:submit|preventDefault={handleSubmit}>
      <label>ชื่อผู้ใช้หรืออีเมล<input type="text" bind:value={identity} autocomplete="username" placeholder="ชื่อผู้ใช้หรืออีเมล" required /></label>
      <label>รหัสผ่าน
        <div class="relative mt-2">
          <LockKeyhole class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <input class="!mt-0 pl-10" type="password" bind:value={password} placeholder="รหัสผ่าน" required />
        </div>
      </label>
      {#if error}<p class="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>{/if}
      <Button size="lg" type="submit" disabled={!identity || !password}>เข้าสู่ระบบ <ArrowRight size={17} /></Button>
    </form>
  </div>
</main>
