<script>
  import { fade, scale, slide } from 'svelte/transition';
  import { Check, Package, Plus, X } from '@lucide/svelte';

  let {
    open = false,
    editingItemId = '',
    form = $bindable({
      name: '',
      category: 'อุปกรณ์ไอที',
      description: '',
      image: '',
      available: 1,
      total: 1,
      location: '713',
      is_active: true,
    }),
    saving = false,
    itemError = '',
    onClose = () => {},
    onSubmit = () => {},
  } = $props();

  let imagePreviewBroken = $state(false);

  $effect(() => {
    void form?.image;
    imagePreviewBroken = false;
  });

  function isValidImageUrl(value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }
</script>

{#if open}
  <div
    role="dialog"
    aria-modal="true"
    aria-label={editingItemId ? 'แก้ไขข้อมูลอุปกรณ์' : 'เพิ่มอุปกรณ์ใหม่'}
    class="fixed inset-0 z-[90] flex items-center justify-center p-4"
  >
    <button
      type="button"
      transition:fade={{ duration: 160 }}
      class="fixed inset-0 cursor-default bg-foreground/40 backdrop-blur-[2px]"
      aria-label="ปิดหน้าต่างแก้ไขข้อมูลของ"
      onclick={onClose}
    ></button>

    <form
      transition:scale={{ start: 0.94, duration: 200 }}
      class="relative z-[95] flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
      onsubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div class="flex items-center justify-between border-b border-border bg-muted/40 px-6 py-4">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-wider text-primary">
            {editingItemId ? 'EDIT INVENTORY ITEM' : 'NEW INVENTORY ITEM'}
          </p>
          <h2 class="mt-0.5 text-lg font-bold text-foreground">
            {editingItemId ? 'แก้ไขข้อมูลอุปกรณ์' : 'เพิ่มอุปกรณ์ใหม่'}
          </h2>
        </div>
        <button type="button" class="icon-btn" aria-label="ปิด" onclick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <!-- Live Image Preview + URL -->
        <div class="flex items-center gap-4 rounded-xl border border-border bg-muted/40 p-3">
          <div class="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-border bg-card p-1">
            {#if isValidImageUrl(form.image) && !imagePreviewBroken}
              <img
                src={form.image.trim()}
                alt="ตัวอย่างรูปภาพ"
                loading="lazy"
                decoding="async"
                class="h-full w-full object-contain"
                onerror={() => (imagePreviewBroken = true)}
              />
            {:else}
              <div class="grid h-full w-full place-items-center text-muted-foreground">
                <Package size={22} />
              </div>
            {/if}
          </div>
          <label class="min-w-0 flex-1 text-xs font-bold text-foreground">
            URL รูปภาพ
            <input
              bind:value={form.image}
              placeholder="https://..."
              class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-xs font-normal"
            />
          </label>
        </div>

        <label class="block text-xs font-bold text-foreground">
          ชื่ออุปกรณ์ <span class="text-destructive">*</span>
          <input
            bind:value={form.name}
            required
            placeholder="เช่น สาย HDMI 10 เมตร"
            class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm font-normal"
          />
        </label>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label class="block text-xs font-bold text-foreground">
            หมวดหมู่ <span class="text-destructive">*</span>
            <input
              bind:value={form.category}
              required
              class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm font-normal"
            />
          </label>
          <label class="block text-xs font-bold text-foreground">
            สถานที่จัดเก็บ
            <input
              bind:value={form.location}
              placeholder="เช่น 713"
              class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <label class="block text-xs font-bold text-foreground">
            จำนวนทั้งหมด <span class="text-destructive">*</span>
            <input
              type="number"
              min="1"
              step="1"
              bind:value={form.total}
              required
              class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm font-mono font-normal"
            />
          </label>
          <label class="block text-xs font-bold text-foreground">
            พร้อมให้ยืม <span class="text-destructive">*</span>
            <input
              type="number"
              min="0"
              step="1"
              bind:value={form.available}
              required
              class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm font-mono font-normal"
            />
          </label>
        </div>

        <label class="block text-xs font-bold text-foreground">
          รายละเอียดเพิ่มเติม
          <textarea
            bind:value={form.description}
            rows="3"
            placeholder="ระบุรายละเอียดสเปกหรือหมายเหตุอุปกรณ์"
            class="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm font-normal"
          ></textarea>
        </label>

        <div class="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
          <div>
            <p class="text-sm font-semibold text-foreground">เปิดให้ยืมในแคตตาล็อก (Active)</p>
            <p class="text-[11px] text-muted-foreground">หากปิดไว้ อุปกรณ์นี้จะถูกซ่อนจากหน้าแคตตาล็อกผู้ยืม</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.is_active}
            aria-label="เปิดให้ยืมในแคตตาล็อก"
            class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring/30 {form.is_active ? 'bg-primary' : 'bg-input'}"
            onclick={() => (form.is_active = !form.is_active)}
          >
            <span
              class="inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 {form.is_active ? 'translate-x-5.5' : 'translate-x-1'}"
            ></span>
          </button>
        </div>

        {#if itemError}
          <p transition:slide={{ duration: 160 }} class="rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs font-semibold text-destructive">
            {itemError}
          </p>
        {/if}
      </div>

      <div class="flex items-center justify-end gap-2.5 border-t border-border bg-muted/40 px-6 py-4">
        <button
          type="button"
          class="rounded-xl border border-input bg-card px-4 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted active:scale-[0.97] transition"
          onclick={onClose}
        >
          ยกเลิก
        </button>
        <button
          type="submit"
          disabled={saving}
          class="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-bold text-primary-foreground shadow-sm hover:brightness-110 active:scale-[0.97] disabled:opacity-60 transition"
        >
          {#if saving}
            กำลังบันทึก...
          {:else if editingItemId}
            <Check size={16} /> บันทึกการแก้ไข
          {:else}
            <Plus size={16} /> เพิ่มรายการ
          {/if}
        </button>
      </div>
    </form>
  </div>
{/if}
