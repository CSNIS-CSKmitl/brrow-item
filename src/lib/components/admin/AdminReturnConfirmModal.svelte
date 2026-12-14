<script>
  import { Button } from '$lib/components/ui';

  let {
    request = null,
    returningId = '',
    returnError = '',
    onCancel = () => {},
    onConfirm = () => {},
  } = $props();
</script>

{#if request}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
    <div class="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl">
      <h3 class="text-lg font-bold text-foreground">ยืนยันการรับคืนอุปกรณ์</h3>
      <p class="mt-2 text-sm text-muted-foreground">
        ยืนยันว่าได้รับคืนอุปกรณ์จาก <b class="text-foreground">{request.borrowerName || '-'}</b> เรียบร้อยแล้วใช่หรือไม่?
      </p>
      {#if returnError}
        <p class="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {returnError}
        </p>
      {/if}
      <div class="mt-5 flex items-center justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!!returningId}
          on:click={onCancel}
        >
          ยกเลิก
        </Button>
        <Button
          size="sm"
          disabled={!!returningId}
          on:click={() => onConfirm(request)}
        >
          {returningId === request.id ? 'กำลังบันทึก...' : 'ยืนยันรับคืนแล้ว'}
        </Button>
      </div>
    </div>
  </div>
{/if}
