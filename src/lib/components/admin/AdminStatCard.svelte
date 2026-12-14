<script>
  let {
    label = '',
    value = 0,
    subtitle = '',
    active = false,
    activeClass = 'border-primary ring-2 ring-primary/20 bg-emerald-50/15',
    labelClass = 'text-muted-foreground',
    valueClass = 'text-foreground',
    iconClass = 'bg-secondary text-info',
    onclick = () => {},
    icon,
  } = $props();
</script>

<button
  type="button"
  class="relative overflow-hidden rounded-2xl border bg-card p-5 sm:p-6 text-left transition hover:-translate-y-0.5 hover:shadow-md {active
    ? activeClass
    : 'border-border'}"
  {onclick}
>
  <div class="flex items-center justify-between">
    <p class="text-xs font-bold {labelClass}">{label}</p>
    <div class="flex h-9 w-9 items-center justify-center rounded-xl {iconClass}">
      {@render icon?.()}
    </div>
  </div>
  <p class="mt-3 text-4xl font-extrabold tracking-tight {valueClass}">{value}</p>
  <p class="mt-2 text-xs font-medium text-muted-foreground">{subtitle}</p>
</button>
