<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { Check, Lock, Plus, X } from '@lucide/svelte';
  import { locale, t } from '../../../renderer/lib/i18n.svelte';

  interface Choice {
    label: string;
    selected: boolean;
    disabled?: boolean;
    lock?: string;
    toggle: () => void;
  }

  let { name, label, choices, prepare, notice, children }: {
    name: string;
    label: string;
    choices: Choice[];
    prepare?: () => void;
    notice?: string;
    children?: Snippet;
  } = $props();

  const id = $props.id();
  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;
  let open = $state(false);
  const sorted = $derived([...choices].sort((a, b) => a.label.localeCompare(b.label, locale.lang)));

  // The top layer escapes both the scrolling tracker and a dimmed defeated row.
  function position() {
    const rect = trigger.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) {
      panel.hidePopover();
      return;
    }
    const { offsetWidth: w, offsetHeight: h } = panel;
    const below = rect.bottom + 5;
    const top = below + h <= innerHeight - 8 ? below : rect.top - h - 5;
    panel.style.left = Math.max(8, Math.min(rect.left, innerWidth - w - 8)) + 'px';
    panel.style.top = Math.max(8, Math.min(top < 8 ? below : top, innerHeight - h - 8)) + 'px';
  }
  $effect(() => {
    if (!open) return;
    const observer = new ResizeObserver(position);
    const visibility = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting && panel?.matches(':popover-open')) panel.hidePopover();
    });
    visibility.observe(trigger);
    observer.observe(panel);
    window.addEventListener('resize', position);
    document.addEventListener('scroll', position, true);
    return () => {
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', position, true);
    };
  });
</script>

<button type="button" class="condition-trigger" bind:this={trigger} popovertarget={id}
  aria-label={label + ' · ' + name} aria-haspopup="dialog" aria-expanded={open}>
  <Plus size={15} />{label}
</button>
<div class="condition-menu" bind:this={panel} {id} popover="auto" role="dialog" aria-label={label + ' · ' + name}
  ontoggle={async e => {
    open = e.newState === 'open';
    if (open) {
      prepare?.();
      await tick();
      if (!panel?.matches(':popover-open')) return;
      position();
      (panel.querySelector<HTMLButtonElement>('.choice:enabled') ?? panel.querySelector<HTMLButtonElement>('.close'))?.focus({ preventScroll: true });
    }
  }}>
  {#if open}
    <div class="heading">
      <strong>{name}</strong>
      <span>{label}</span>
      <button class="close" type="button" aria-label={t('app.close')} popovertarget={id} popovertargetaction="hide"><X size={16} /></button>
    </div>
    <div class="choices">
      {#each sorted as item (item.label)}
        <button type="button" class="choice" aria-pressed={item.selected} disabled={item.disabled || !!item.lock}
          title={item.lock} onclick={item.toggle}>
          <span class="mark">{#if item.lock}<Lock size={13} />{:else if item.selected}<Check size={14} strokeWidth={3} />{/if}</span>
          {item.label}
        </button>
      {/each}
    </div>
    {#if children}{@render children()}{/if}
    {#if notice}<div class="notice" role="status">{notice}</div>{/if}
  {/if}
</div>

<style>
  button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; display: inline-flex; align-items: center; }
  .condition-trigger {
    color: var(--text-normal); background: var(--bg-primary); border: 1px solid var(--border);
    font-size: 12px; font-weight: 500; border-radius: var(--radius-s); padding: 0 5px; height: 30px; gap: 3px;
  }
  .condition-trigger :global(svg), .condition-trigger:is(:hover, [aria-expanded=true]) { color: var(--accent); }
  .condition-trigger:is(:hover, [aria-expanded=true]) { border-color: var(--accent); }
  .condition-menu {
    position: fixed; inset: auto; margin: 0; box-sizing: border-box;
    width: min(390px, 100vw - 16px); max-height: calc(100vh - 16px); overflow: auto; overscroll-behavior: contain;
    padding: 10px; border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 8px 32px #0005;
    background: var(--bg-primary); color: var(--text-normal); font-size: 13px; white-space: normal;
  }
  .heading { display: flex; align-items: center; gap: 8px; padding: 0 0 8px 5px; }
  .heading strong { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 15px; }
  .heading span, .notice, .close { color: var(--text-muted); font-size: 12px; }
  .close { margin-left: auto; padding: 5px; border-radius: var(--radius-s); }
  .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
  .choice { padding: 8px; gap: 8px; text-align: left; border-radius: var(--radius-s); overflow-wrap: anywhere; }
  .mark { flex: none; width: 15px; height: 15px; border-radius: 4px; border: 1px solid var(--text-faint); display: grid; place-items: center; }
  .choice[aria-pressed=true] { background: var(--accent-soft); }
  .choice[aria-pressed=true] .mark { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .choice:focus-visible, .close:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .choice:enabled:hover, .close:hover { background: var(--bg-active); }
  .choice:disabled { color: var(--text-muted); cursor: default; }
  .notice { padding: 8px 5px 0; }
</style>
