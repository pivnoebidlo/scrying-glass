<!-- No adventure selection, editors, scene activation or player broadcasts. -->
<script lang="ts">
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { allFiles, vaultUrl, type VaultFolder, type VaultFile } from '../../../shared/vault';
  import type { Scene } from '../../scenes/types';
  import { openRepo } from '../../repo/ui/repo.svelte';

  let { name, system, folder, scenes }: { name: string; system: string; folder?: VaultFolder; scenes: Scene[] } = $props();
  let expanded = $state(false);
  let selected = $state('');
  const files = $derived(expanded && folder ? allFiles(folder) : []);

  async function read(file: VaultFile) {
    try {
      if (file.kind === 'note') return (await window.api.readNote(file.path))?.text;
      if (file.kind === 'page') return await window.api.readPage(file.path);
      if (file.kind === 'entry') return await window.api.readEntry(file.path);
    } catch {
      return null;
    }
  }
</script>

<details class="preview" bind:open={expanded}>
  <summary><strong>{name}</strong> · {t('adv.readOnly')} · {t('adv.missingSystem')} ({system})</summary>
  {#if expanded}
    <button class="btn" onclick={() => openRepo('all', 'systems', 'adventures')}>{t('adv.findSystems')}</button>
    {#if scenes.length}
      <h4>{t('adv.previewScenes')} · {scenes.length}</h4>
      {#each scenes as scene}
        {#if scene.guide}
          <details>
            <summary>{scene.name}</summary>
            {#each [scene.guide.read, scene.guide.gm, scene.guide.tip] as text}
              {#if text}<p>{text}</p>{/if}
            {/each}
          </details>
        {:else}<div>{scene.name}</div>{/if}
      {/each}
    {/if}
    <h4>{t('adv.previewFiles')} · {files.length}</h4>
    {#each files as file (file.path)}
      {@const label = file.path.slice(name.length + 1)}
      {#if ['page', 'entry', 'note', 'image', 'video', 'audio'].includes(file.kind)}
        <div><button class="link" aria-expanded={selected === file.path} onclick={() => selected = selected === file.path ? '' : file.path}>{label}</button></div>
        {#if selected === file.path}
          {#if file.kind === 'image'}<img src={vaultUrl(file.path)} alt={file.name} />
          {:else if file.kind === 'audio'}<audio controls src={vaultUrl(file.path)}></audio>
          {:else if file.kind === 'video'}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video controls src={vaultUrl(file.path)}></video>
          {:else}
            {#await read(file)}…{:then text}<p>{text ?? t('adv.noteError')}</p>{/await}
          {/if}
        {/if}
      {:else}<div class="faint">{label}</div>{/if}
    {/each}
  {/if}
</details>

<style>
  .preview { margin: 10px 0; padding: 12px; border: 1px solid var(--border); border-radius: 8px; overflow-wrap: anywhere; }
  summary { cursor: pointer; }
  .btn, h4 { margin: 12px 0 6px; }
  p { white-space: pre-wrap; user-select: text; }
  img, video, audio { max-width: 100%; max-height: 50vh; }
</style>
