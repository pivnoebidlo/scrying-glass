<!-- Right panel: the switch of the sheets on phones and the party with a QR code each. -->
<script lang="ts">
  import PhonePermission from './PhonePermission.svelte';
  import { Copy, Monitor, QrCode, RefreshCw } from '@lucide/svelte';
  import ContextMenu from '../../../renderer/lib/ContextMenu.svelte';
  import HelpTip from '../../../renderer/lib/HelpTip.svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import type { PlayerRow } from '../../../shared/players';
  import { players } from './players.svelte';
  import AdvancementReview from './AdvancementReview.svelte';

  let { app }: ModuleProps<'players'> = $props();

  const s = $derived(players.status);
  const pending = $derived(Object.values(app.players.advancements ?? {}).filter((request) => request.status === 'pending'));
  let menu = $state<{ x: number; y: number; row: PlayerRow } | null>(null);
  const openMenu = (e: MouseEvent, row: PlayerRow) => {
    e.preventDefault();
    menu = { x: e.clientX, y: e.clientY, row };
  };
  const renew = (row: PlayerRow) => {
    if (confirm(t('pl.renewQ', { name: row.name }))) void players.renew(row.ref);
  };
</script>

{#if pending.length}
  <section class="pending">
    <h3>{t('pl.adv.queue', { count: pending.length })}</h3>
    {#each pending as request (request.id)}
      <AdvancementReview {request} pack={app.vault.systems.find((p) => p.id === request.system)} />
    {/each}
  </section>
{/if}

<label class="switch">
  <input type="checkbox" checked={s.on} onchange={(e) => void players.toggle(e.currentTarget.checked)} />
  {t('pl.serve')}
  <HelpTip text={t('pl.serveHint')} />
</label>
{#if s.party.length}
  <button class="btn codes" class:on={players.codes} onclick={() => void players.showCodes(!players.codes)}>
    <Monitor size={14} /> {players.codes ? t('pl.codesOff') : t('pl.codesOn')}
  </button>
{/if}
{#if s.error}<p class="warning">{t('pl.failed', { error: s.error })}</p>{/if}
{#if s.on && !s.addresses.length}<p class="warning">{t('pl.noNetwork')}</p>{/if}
<ul>
  {#each s.party as row (row.token)}
    <li>
      <button class="row" title={t('pl.showQr')} onclick={() => void players.show(row)} oncontextmenu={(e) => openMenu(e, row)}>
        <QrCode size={14} />
        <span class="name">{row.name}</span>
        {#if row.clients}<span class="dot" title={t('pl.connected', { count: row.clients })}></span>{/if}
      </button>
      <PhonePermission {row} />
    </li>
  {/each}
</ul>

{#if menu}
  {@const row = menu.row}
  <ContextMenu
    x={menu.x}
    y={menu.y}
    onclose={() => (menu = null)}
    items={[
      { label: t('pl.showQr'), icon: QrCode, action: () => void players.show(row) },
      { label: t('pl.copy'), icon: Copy, action: () => void navigator.clipboard.writeText(players.urlOf(row)) },
      ...(row.relayUrl ? [{ label: t('pl.copyRelay'), icon: Copy, action: () => void navigator.clipboard.writeText(row.relayUrl!) }] : []),
      { label: t('pl.renew'), icon: RefreshCw, action: () => renew(row) },
    ]}
  />
{/if}

<style>
  .pending { margin-bottom: 10px; }
  .pending h3 { margin: 0 0 4px; font-size: inherit; }
  .switch {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .codes {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 6px;
  }
  .codes.on {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .warning {
    margin: 6px 0 0;
    color: var(--warning);
  }
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 4px 6px;
    border: none;
    border-radius: var(--radius-s);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background: var(--bg-hover);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--success);
  }
</style>
