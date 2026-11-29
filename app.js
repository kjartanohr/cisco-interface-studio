(function () {
  'use strict';

  const { PRESETS } = window.CiscoPresets;
  const Parser = window.CiscoParser;

  const state = {
    rawText: '',
    model: null,
    dialectOverride: 'auto', // 'auto' | 'ios' | 'smb'
    selectedPortIds: new Set(),
    primaryPortId: null,
    lastClickedPortId: null,
    multiSelectMode: false,
    activeFilter: 'all',
    searchQuery: '',
    outputMode: 'delta', // 'delta' | 'stanza' | 'diff' | 'rollback'
    options: {
      includeWrapper: true,
      incrementalTrunk: true,
      useInterfaceRange: true,
      includeSave: false,
      includeComments: false
    },
    lastGeneratedCliText: ''
  };

  // DOM Elements
  const els = {
    presetSelect: document.getElementById('preset-select'),
    fileInput: document.getElementById('file-input'),
    dialectSelect: document.getElementById('dialect-select'),
    btnToggleInput: document.getElementById('btn-toggle-input'),
    btnTheme: document.getElementById('btn-theme'),
    telemetryItems: document.getElementById('telemetry-items'),
    detectedDialectBadge: document.getElementById('detected-dialect-badge'),
    changesSummaryPill: document.getElementById('changes-summary-pill'),
    btnResetAll: document.getElementById('btn-reset-all'),
    workspace: document.getElementById('workspace'),
    inputStats: document.getElementById('input-stats'),
    btnPasteClipboard: document.getElementById('btn-paste-clipboard'),
    btnRedact: document.getElementById('btn-redact'),
    btnClearInput: document.getElementById('btn-clear-input'),
    chkAutoRedact: document.getElementById('chk-auto-redact'),
    rawConfigInput: document.getElementById('raw-config-input'),
    chassisHostname: document.getElementById('chassis-hostname'),
    chassisSubtitle: document.getElementById('chassis-subtitle'),
    btnMultiselectToggle: document.getElementById('btn-multiselect-toggle'),
    btnAddVlan: document.getElementById('btn-add-vlan'),
    btnAddLag: document.getElementById('btn-add-lag'),
    switchFaceplate: document.getElementById('switch-faceplate'),
    logicalStrip: document.getElementById('logical-strip'),
    portSearch: document.getElementById('port-search'),
    filterPills: document.getElementById('filter-pills'),
    portStripList: document.getElementById('port-strip-list'),
    portEditorContainer: document.getElementById('port-editor-container'),
    outputStats: document.getElementById('output-stats'),
    btnCopyCli: document.getElementById('btn-copy-cli'),
    btnDownloadCli: document.getElementById('btn-download-cli'),
    outputTabs: document.getElementById('output-tabs'),
    optWrapper: document.getElementById('opt-wrapper'),
    optIncrementalTrunk: document.getElementById('opt-incremental-trunk'),
    optInterfaceRange: document.getElementById('opt-interface-range'),
    optSaveConfig: document.getElementById('opt-save-config'),
    optComments: document.getElementById('opt-comments'),
    cliOutput: document.getElementById('cli-output'),
    modalBackdrop: document.getElementById('modal-backdrop'),
    modalTitle: document.getElementById('modal-title'),
    modalBody: document.getElementById('modal-body'),
    modalClose: document.getElementById('modal-close'),
    toast: document.getElementById('toast')
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2600);
  }

  function getEffectiveDialect() {
    if (state.dialectOverride !== 'auto') return state.dialectOverride;
    return state.model ? state.model.detectedDialect : 'ios';
  }

  function getSelectedPorts() {
    if (!state.model) return [];
    return state.model.interfaces.filter(p => state.selectedPortIds.has(p.id));
  }

  function getPrimaryPort() {
    if (!state.model || state.model.interfaces.length === 0) return null;
    const found = state.model.interfaces.find(p => p.id === state.primaryPortId);
    if (found) return found;
    const firstSelected = getSelectedPorts()[0];
    if (firstSelected) return firstSelected;
    return state.model.interfaces[0];
  }

  function loadConfigText(rawText, preserveSelection = false) {
    state.rawText = rawText;
    els.rawConfigInput.value = rawText;
    state.model = Parser.parseCiscoConfig(rawText);

    const lineCount = rawText ? rawText.split(/\r?\n/).length : 0;
    const physCount = state.model.interfaces.filter(p => p.meta.kind === 'physical').length;
    const lagCount = state.model.interfaces.filter(p => p.meta.kind === 'port-channel').length;
    const sviCount = state.model.interfaces.filter(p => p.meta.kind === 'svi').length;
    const showTechNote = state.model.systemInfo.hasShowTech ? ' • show tech telemetri aktiv' : '';
    els.inputStats.textContent = `${lineCount} linjer • ${physCount} porter, ${lagCount} LAG, ${sviCount} SVI${showTechNote}`;

    if (!preserveSelection || state.selectedPortIds.size === 0) {
      state.selectedPortIds.clear();
      const firstPort = state.model.interfaces[0];
      if (firstPort) {
        state.selectedPortIds.add(firstPort.id);
        state.primaryPortId = firstPort.id;
        state.lastClickedPortId = firstPort.id;
      } else {
        state.primaryPortId = null;
      }
    }

    renderAll();
  }

  function renderAll() {
    renderTelemetryAndChassis();
    renderPortBrowser();
    renderPortEditor();
    renderOutputPane();
  }

  function renderAfterFieldEdit(rebuildEditor = false) {
    renderTelemetryAndChassis();
    renderPortBrowser();
    if (rebuildEditor) {
      renderPortEditor();
    } else {
      renderEditorDynamicBanners();
    }
    renderOutputPane();
  }

  function portBadgeSummary(port) {
    const cfg = port.current;
    if (cfg.shutdown) return 'SHUT';
    if (cfg.channelGroup) return `Po${cfg.channelGroup}`;
    if (port.meta.kind === 'svi') return cfg.ipAddress ? cfg.ipAddress.split(' ')[0] : 'L2-VLAN';
    if (cfg.mode === 'routed') return 'L3';
    if (cfg.mode === 'trunk' || cfg.mode === 'general') return 'TRK';
    if (cfg.mode === 'access') return `V${cfg.accessVlan}`;
    return 'DEF';
  }

  function portModeClass(port) {
    const cfg = port.current;
    if (cfg.shutdown) return 'is-shutdown';
    if (cfg.channelGroup) return 'mode-lag';
    if (cfg.mode === 'routed' || port.meta.kind === 'svi') return 'mode-routed';
    if (cfg.mode === 'trunk' || cfg.mode === 'general') return 'mode-trunk';
    if (cfg.mode === 'access') return 'mode-access';
    return 'mode-default';
  }

  function portLedClass(port) {
    const t = port.telemetry;
    if (port.current.shutdown) return '';
    if (t && t.linkState) {
      if (t.linkState === 'err-disabled') return 'led-err';
      if (t.linkState === 'up') {
        return t.operSpeed === '100' || t.operSpeed === '10' ? 'led-up-100m' : 'led-up-1g';
      }
      return '';
    }
    return '';
  }

  function buildPortTooltip(port, dialect) {
    const cfg = port.current;
    const parts = [`${port.name}`];
    if (cfg.description) parts.push(`Beskrivelse: ${cfg.description}`);
    if (port.telemetry && port.telemetry.linkState) {
      const spd = port.telemetry.operSpeed ? ` (${port.telemetry.operSpeed}M ${port.telemetry.operDuplex || ''})` : '';
      parts.push(`Fysisk link: ${port.telemetry.linkState.toUpperCase()}${spd}`);
    }
    if (port.telemetry && port.telemetry.neighbors && port.telemetry.neighbors.length > 0) {
      const n = port.telemetry.neighbors[0];
      parts.push(`${n.proto}-nabo: ${n.systemName} (${n.remotePort})`);
    }
    if (cfg.shutdown) parts.push('Admin: SHUTDOWN');
    else if (cfg.channelGroup) parts.push(`LAG: Port-channel${cfg.channelGroup} (${cfg.channelMode || 'auto'})`);
    else if (cfg.mode === 'trunk') {
      const vl = cfg.trunkAllowedAll ? 'all' : Parser.formatVlanRangeString(cfg.trunkVlans) || 'none';
      parts.push(`Modus: Trunk (Native ${cfg.nativeVlan}, Allowed: ${vl})`);
    } else if (cfg.mode === 'access') {
      parts.push(`Modus: Access VLAN ${cfg.accessVlan}${cfg.voiceVlan ? ` + Voice ${cfg.voiceVlan}` : ''}`);
    }
    if (Parser.isPortModified(port, dialect)) parts.push('★ Endret (klar i Output-vinduet)');
    return parts.join('\n');
  }

  function renderTelemetryAndChassis() {
    if (!state.model) return;
    const dialect = getEffectiveDialect();
    const sys = state.model.systemInfo;

    els.detectedDialectBadge.textContent =
      state.dialectOverride === 'auto'
        ? `Auto: ${dialect === 'smb' ? 'Cisco SMB / SG300' : 'Cisco IOS / IOS-XE'}`
        : `Valgt: ${dialect === 'smb' ? 'Cisco SMB / SG300' : 'Cisco IOS / IOS-XE'}`;

    const physPorts = state.model.interfaces.filter(p => p.meta.kind === 'physical');
    const lagPorts = state.model.interfaces.filter(p => p.meta.kind === 'port-channel');
    const sviPorts = state.model.interfaces.filter(p => p.meta.kind === 'svi');

    let warnPortsCount = 0;
    let modifiedCount = 0;
    let upCount = 0;
    for (const p of state.model.interfaces) {
      const findings = Parser.auditPort(p, state.model);
      if (findings.some(f => f.severity === 'warn' || f.severity === 'info')) warnPortsCount++;
      if (Parser.isPortModified(p, dialect)) modifiedCount++;
      if (p.meta.kind === 'physical' && p.telemetry?.linkState === 'up') upCount++;
    }

    const chips = [];
    chips.push(`<span class="tel-chip">🖧 Host: <strong>${escapeHtml(state.model.hostname)}</strong></span>`);
    if (sys.description) {
      chips.push(`<span class="tel-chip">Modell: <strong>${escapeHtml(sys.description)}</strong></span>`);
    }
    if (sys.swVersion) {
      chips.push(`<span class="tel-chip">SW: <strong>${escapeHtml(sys.swVersion)}</strong></span>`);
    }
    if (sys.uptime) {
      chips.push(`<span class="tel-chip">Oppetid: <strong>${escapeHtml(sys.uptime)}</strong></span>`);
    }
    if (sys.hasShowTech && physPorts.length > 0) {
      chips.push(`<span class="tel-chip">Link UP: <strong>${upCount} / ${physPorts.length}</strong></span>`);
    }
    if (sys.cpuSummary) {
      chips.push(`<span class="tel-chip">CPU: <strong>${escapeHtml(sys.cpuSummary)}</strong></span>`);
    }
    chips.push(`<span class="tel-chip">VLAN: <strong>${state.model.vlans.length}</strong></span>`);
    if (warnPortsCount > 0) {
      chips.push(
        `<span class="tel-chip clickable" id="tel-warn-chip" title="Klikk for å filtrere porter med sikkerhets-/konfigurasjonssjekkpunkter">⚠ ${warnPortsCount} porter med sjekkpunkter</span>`
      );
    }
    els.telemetryItems.innerHTML = chips.join('');

    const warnChip = document.getElementById('tel-warn-chip');
    if (warnChip) {
      warnChip.addEventListener('click', () => {
        state.activeFilter = state.activeFilter === 'warnings' ? 'all' : 'warnings';
        syncFilterPills();
        renderPortBrowser();
      });
    }

    const newVlansCount = state.model.vlans.filter(v => !state.model.originalVlanIds.has(v.id)).length;
    const totalChanges = modifiedCount + newVlansCount;
    if (totalChanges > 0) {
      els.changesSummaryPill.textContent = `${modifiedCount} port${modifiedCount === 1 ? '' : 'er'}${newVlansCount ? ` + ${newVlansCount} VLAN` : ''} endret`;
      els.changesSummaryPill.classList.add('has-changes');
      els.btnResetAll.classList.remove('hidden');
    } else {
      els.changesSummaryPill.textContent = 'Ingen endringer';
      els.changesSummaryPill.classList.remove('has-changes');
      els.btnResetAll.classList.add('hidden');
    }

    els.chassisHostname.textContent = state.model.hostname;
    els.chassisSubtitle.textContent = state.selectedPortIds.size > 1
      ? `${state.selectedPortIds.size} porter valgt for felles konfigurasjon (interface range)`
      : 'Klikk på en port for å konfigurere • Shift+klikk velger rekke • Ctrl+klikk velger flere';

    renderFaceplate(physPorts, dialect);
    renderLogicalStrip(lagPorts, sviPorts, dialect);
  }

  function buildPortJackHtml(port, dialect) {
    const isSelected = state.selectedPortIds.has(port.id);
    const isMod = Parser.isPortModified(port, dialect);
    const findings = Parser.auditPort(port, state.model);
    const hasWarn = findings.some(f => f.severity === 'warn' || f.severity === 'info');
    const hasNbr = port.telemetry?.neighbors && port.telemetry.neighbors.length > 0;
    const sfpClass = port.meta.isSfpGuess || port.meta.isComboOrFiber ? 'is-sfp' : '';

    return `
      <button
        type="button"
        class="port-jack ${portModeClass(port)} ${sfpClass} ${isSelected ? 'selected' : ''}"
        data-port-id="${escapeHtml(port.id)}"
        title="${escapeHtml(buildPortTooltip(port, dialect))}"
      >
        <span class="port-top-row">
          <span class="port-led ${portLedClass(port)}"></span>
          <span class="port-flags">
            ${hasNbr ? '<span class="flag-nbr" title="LLDP/CDP-nabo oppdaget">⇄</span>' : ''}
            ${hasWarn ? '<span class="flag-warn">!</span>' : ''}
            ${isMod ? '<span class="flag-mod"></span>' : ''}
          </span>
        </span>
        <span class="port-num">${escapeHtml(port.meta.shortLabel)}</span>
        <span class="port-tag">${escapeHtml(portBadgeSummary(port))}</span>
      </button>
    `;
  }

  function renderFaceplate(physPorts, dialect) {
    if (physPorts.length === 0) {
      els.switchFaceplate.innerHTML = `<div class="cli-empty">Ingen fysiske porter funnet i konfigurasjonen. Lim inn en Cisco-konfigurasjon til venstre.</div>`;
      return;
    }

    const mainPorts = physPorts.filter(p => !p.meta.isSfpGuess && !p.meta.isUplinkTail);
    const uplinkPorts = physPorts.filter(p => p.meta.isSfpGuess || p.meta.isUplinkTail);

    // Split main ports into realistic 8-port or 12-port banks (2 rows: odd top, even bottom)
    const bankSize = mainPorts.length > 24 ? 12 : 8;
    const bankHtmls = [];
    for (let i = 0; i < mainPorts.length; i += bankSize) {
      const slice = mainPorts.slice(i, i + bankSize);
      bankHtmls.push(`<div class="port-bank">${slice.map(p => buildPortJackHtml(p, dialect)).join('')}</div>`);
    }

    let html = bankHtmls.join('<div class="port-bank-divider"></div>');

    if (uplinkPorts.length > 0) {
      html += `
        <div class="uplink-bank-wrap">
          <div class="port-bank">${uplinkPorts.map(p => buildPortJackHtml(p, dialect)).join('')}</div>
          <span class="uplink-label">Uplink / Combo / SFP+</span>
        </div>
      `;
    }

    els.switchFaceplate.innerHTML = html;

    els.switchFaceplate.querySelectorAll('.port-jack').forEach(btn => {
      btn.addEventListener('click', (ev) => handlePortSelectionClick(btn.dataset.portId, ev));
    });
  }

  function renderLogicalStrip(lagPorts, sviPorts, dialect) {
    if (lagPorts.length === 0 && sviPorts.length === 0) {
      els.logicalStrip.classList.add('hidden');
      return;
    }
    els.logicalStrip.classList.remove('hidden');

    const parts = [];
    if (lagPorts.length > 0) {
      parts.push(`<span class="logical-group-label">LAG / Port-Channel:</span>`);
      for (const p of lagPorts) {
        const sel = state.selectedPortIds.has(p.id) ? 'selected' : '';
        const shut = p.current.shutdown ? 'is-shut' : '';
        const mod = Parser.isPortModified(p, dialect);
        const led = portLedClass(p);
        parts.push(`
          <button type="button" class="logical-chip ${sel} ${shut}" data-port-id="${escapeHtml(p.id)}" title="${escapeHtml(buildPortTooltip(p, dialect))}">
            ${led ? `<i class="dot ${led}"></i>` : ''}
            <strong>${escapeHtml(p.meta.shortLabel)}</strong>
            <span>${escapeHtml(portBadgeSummary(p))}</span>
            ${mod ? '<i class="dot mod-dot"></i>' : ''}
          </button>
        `);
      }
    }

    if (sviPorts.length > 0) {
      parts.push(`<span class="logical-group-label" style="margin-left:8px;">SVI / VLAN-grensesnitt:</span>`);
      // Prioritize SVIs with IP address or modified state, plus currently selected, up to compact display or all
      for (const p of sviPorts) {
        const hasIp = Boolean(p.current.ipAddress || p.current.ipDhcp === 'enabled');
        const isMod = Parser.isPortModified(p, dialect);
        const isSel = state.selectedPortIds.has(p.id);
        if (!hasIp && !isMod && !isSel && sviPorts.length > 14) continue;
        parts.push(`
          <button type="button" class="logical-chip ${isSel ? 'selected' : ''} ${p.current.shutdown ? 'is-shut' : ''}" data-port-id="${escapeHtml(p.id)}" title="${escapeHtml( p.current.vlanName || p.current.description || p.name )}">
            <strong>${escapeHtml(p.meta.shortLabel)}</strong>
            <span>${escapeHtml(p.current.ipAddress ? p.current.ipAddress.split(' ')[0] : (p.current.vlanName || 'L2'))}</span>
            ${isMod ? '<i class="dot mod-dot"></i>' : ''}
          </button>
        `);
      }
      if (sviPorts.length > 14) {
        parts.push(`<button type="button" class="btn btn-xs" id="btn-show-all-svis" title="Vis alle ${sviPorts.length} VLAN-grensesnitt i portlisten under">Vis alle ${sviPorts.length} SVI ↓</button>`);
      }
    }

    els.logicalStrip.innerHTML = parts.join('');
    els.logicalStrip.querySelectorAll('.logical-chip').forEach(btn => {
      btn.addEventListener('click', (ev) => handlePortSelectionClick(btn.dataset.portId, ev));
    });
    const showAllSvisBtn = document.getElementById('btn-show-all-svis');
    if (showAllSvisBtn) {
      showAllSvisBtn.addEventListener('click', () => {
        state.activeFilter = 'svi';
        syncFilterPills();
        renderPortBrowser();
      });
    }
  }

  function handlePortSelectionClick(portId, ev) {
    if (!state.model) return;
    const isRangeClick = ev && ev.shiftKey && state.lastClickedPortId;
    const isToggleClick = state.multiSelectMode || (ev && (ev.ctrlKey || ev.metaKey));

    if (isRangeClick) {
      const list = state.model.interfaces;
      const idxA = list.findIndex(p => p.id === state.lastClickedPortId);
      const idxB = list.findIndex(p => p.id === portId);
      if (idxA !== -1 && idxB !== -1) {
        const [from, to] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        const sameKind = list[idxB].meta.kind;
        if (!isToggleClick) state.selectedPortIds.clear();
        for (let k = from; k <= to; k++) {
          if (list[k].meta.kind === sameKind) state.selectedPortIds.add(list[k].id);
        }
        state.primaryPortId = portId;
      }
    } else if (isToggleClick) {
      if (state.selectedPortIds.has(portId)) {
        if (state.selectedPortIds.size > 1) {
          state.selectedPortIds.delete(portId);
          if (state.primaryPortId === portId) {
            state.primaryPortId = Array.from(state.selectedPortIds)[0];
          }
        }
      } else {
        state.selectedPortIds.add(portId);
        state.primaryPortId = portId;
      }
    } else {
      state.selectedPortIds.clear();
      state.selectedPortIds.add(portId);
      state.primaryPortId = portId;
    }

    state.lastClickedPortId = portId;
    renderAll();
  }

  function portMatchesFilter(port, dialect) {
    const cfg = port.current;
    const f = state.activeFilter;
    if (f === 'physical' && port.meta.kind !== 'physical') return false;
    if (f === 'port-channel' && port.meta.kind !== 'port-channel') return false;
    if (f === 'svi' && port.meta.kind !== 'svi') return false;
    if (f === 'up' && port.telemetry?.linkState !== 'up') return false;
    if (f === 'access' && cfg.mode !== 'access') return false;
    if (f === 'trunk' && cfg.mode !== 'trunk' && cfg.mode !== 'general') return false;
    if (f === 'shut' && !cfg.shutdown) return false;
    if (f === 'warnings') {
      const findings = Parser.auditPort(port, state.model);
      if (!findings.some(x => x.severity === 'warn' || x.severity === 'info')) return false;
    }
    if (f === 'modified' && !Parser.isPortModified(port, dialect)) return false;

    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const nbrText = (port.telemetry?.neighbors || []).map(n => `${n.systemName} ${n.deviceId} ${n.remotePort}`).join(' ');
      const vlanText = cfg.mode === 'access'
        ? `${cfg.accessVlan}`
        : cfg.mode === 'trunk'
          ? `${cfg.nativeVlan} ${Parser.formatVlanRangeString(cfg.trunkVlans)}`
          : '';
      const haystack = `${port.name} ${port.meta.shortLabel} ${cfg.description} ${cfg.vlanName} ${cfg.ipAddress} ${vlanText} ${nbrText}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  }

  function renderPortBrowser() {
    if (!state.model) return;
    const dialect = getEffectiveDialect();
    const filtered = state.model.interfaces.filter(p => portMatchesFilter(p, dialect));

    if (filtered.length === 0) {
      els.portStripList.innerHTML = `<div class="cli-empty" style="grid-column:1/-1;padding:10px;">Ingen grensesnitt matcher filteret.</div>`;
      return;
    }

    els.portStripList.innerHTML = filtered
      .map(port => {
        const isSel = state.selectedPortIds.has(port.id);
        const isMod = Parser.isPortModified(port, dialect);
        const led = portLedClass(port);
        const subText =
          port.current.description ||
          port.current.vlanName ||
          (port.telemetry?.neighbors?.[0] ? `⇄ ${port.telemetry.neighbors[0].systemName}` : '') ||
          (port.current.shutdown ? 'Administrativt nede' : 'Ingen beskrivelse');

        return `
          <button type="button" class="port-row-item ${isSel ? 'selected' : ''}" data-port-id="${escapeHtml(port.id)}">
            <div class="port-row-main">
              <div class="port-row-title">
                ${led ? `<i class="dot ${led}"></i>` : ''}
                <span>${escapeHtml(port.meta.shortLabel)}</span>
                ${isMod ? '<i class="dot mod-dot"></i>' : ''}
              </div>
              <div class="port-row-desc">${escapeHtml(subText)}</div>
            </div>
            <span class="port-row-badge">${escapeHtml(portBadgeSummary(port))}</span>
          </button>
        `;
      })
      .join('');

    els.portStripList.querySelectorAll('.port-row-item').forEach(btn => {
      btn.addEventListener('click', (ev) => handlePortSelectionClick(btn.dataset.portId, ev));
    });
  }

  /**
   * Apply a mutation function across all currently selected ports (of compatible kind).
   */
  function mutateSelectedPorts(mutatorFn, rebuildEditor = false) {
    const selected = getSelectedPorts();
    if (selected.length === 0) return;
    for (const port of selected) {
      mutatorFn(port.current, port);
    }
    renderAfterFieldEdit(rebuildEditor);
  }

  function applyQuickTemplate(templateId) {
    const dialect = getEffectiveDialect();
    const hasBlackhole = state.model.vlans.some(v => v.id === 999);
    const defaultDataVlan =
      state.model.vlans.find(v => v.id === 105 || v.id === 10)?.id ||
      state.model.vlans.find(v => v.id > 1)?.id ||
      1;
    const defaultVoiceVlan = state.model.vlans.find(v => v.id === 200 || v.id === 20)?.id || '';
    const defaultMgmtVlan = state.model.vlans.find(v => v.id === 99 || v.id === 60)?.id || 1;
    const allDefinedNonDefault = state.model.vlans.filter(v => v.id > 1 && v.id !== 999).map(v => v.id);

    mutateSelectedPorts((cfg, port) => {
      if (port.meta.kind === 'svi') return;
      if (templateId === 'client-voice') {
        cfg.shutdown = false;
        cfg.mode = 'access';
        cfg.accessVlan = defaultDataVlan;
        if (defaultVoiceVlan) cfg.voiceVlan = String(defaultVoiceVlan);
        cfg.stpEnabled = true;
        cfg.portfast = 'edge';
        cfg.bpduguard = 'enable';
        cfg.channelGroup = '';
      } else if (templateId === 'access-clean') {
        cfg.shutdown = false;
        cfg.mode = 'access';
        if (cfg.accessVlan === 1) cfg.accessVlan = defaultDataVlan;
        cfg.voiceVlan = '';
        cfg.stpEnabled = true;
        cfg.portfast = 'edge';
        cfg.bpduguard = 'enable';
      } else if (templateId === 'hypervisor-trunk') {
        cfg.shutdown = false;
        cfg.mode = 'trunk';
        cfg.stpEnabled = true;
        cfg.portfast = 'trunk';
        cfg.bpduguard = '';
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = allDefinedNonDefault.length > 0 ? [...allDefinedNonDefault] : [10, 20, 30];
      } else if (templateId === 'ap-trunk') {
        cfg.shutdown = false;
        cfg.mode = 'trunk';
        cfg.nativeVlan = defaultMgmtVlan;
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = allDefinedNonDefault.length > 0 ? [...allDefinedNonDefault] : [10, 30, 40];
        cfg.poe = 'auto';
        cfg.stpEnabled = true;
        cfg.portfast = 'trunk';
        cfg.bpduguard = '';
      } else if (templateId === 'uplink-core') {
        cfg.shutdown = false;
        cfg.mode = 'trunk';
        cfg.nativeVlan = defaultMgmtVlan;
        cfg.nonegotiate = dialect === 'ios';
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = allDefinedNonDefault.length > 0 ? [...allDefinedNonDefault] : [10, 20, 30, 99];
        cfg.dhcpSnoopingTrust = dialect === 'ios';
        cfg.arpInspectionTrust = dialect === 'ios';
        cfg.stpEnabled = true;
        cfg.portfast = '';
        cfg.bpduguard = '';
      } else if (templateId === 'park-unused') {
        cfg.shutdown = true;
        cfg.mode = 'access';
        cfg.accessVlan = hasBlackhole ? 999 : 1;
        cfg.voiceVlan = '';
        cfg.description = dialect === 'smb' ? 'UBRUKT_PORT' : 'Sikret_Ubrukt';
        cfg.stpEnabled = true;
        cfg.portfast = '';
        cfg.bpduguard = 'enable';
        cfg.channelGroup = '';
      }
    }, true);

    showToast('Portmal brukt — se oppdatert CLI til høyre!');
  }

  function buildVlanOptionsHtml(selectedId, includeDefaultOne = true) {
    const vlans = state.model ? state.model.vlans : [{ id: 1, name: 'default' }];
    return vlans
      .filter(v => includeDefaultOne || v.id !== 1)
      .map(v => {
        const label = v.name && v.name !== String(v.id) ? `${v.id} — ${v.name}` : `VLAN ${v.id}`;
        return `<option value="${v.id}" ${Number(selectedId) === v.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
      })
      .join('');
  }

  function renderEditorDynamicBanners() {
    const port = getPrimaryPort();
    if (!port) return;
    const auditBox = document.getElementById('editor-audit-container');
    if (auditBox) {
      auditBox.innerHTML = buildAuditFindingsHtml(port);
      bindAuditFixButtons(auditBox, port);
    }
    const resetPortBtn = document.getElementById('btn-revert-port');
    if (resetPortBtn) {
      const anyMod = getSelectedPorts().some(p => Parser.isPortModified(p, getEffectiveDialect()));
      resetPortBtn.classList.toggle('hidden', !anyMod);
    }
  }

  function buildAuditFindingsHtml(port) {
    const findings = Parser.auditPort(port, state.model);
    if (findings.length === 0) return '';
    return `
      <div class="audit-list">
        ${findings
          .map(f => {
            let fixBtn = '';
            if (f.code === 'UNUSED_OPEN') {
              fixBtn = `<button type="button" class="btn btn-xs btn-primary" data-audit-fix="UNUSED_OPEN">🔒 Steng &amp; sikre nå</button>`;
            } else if (f.code === 'STP_CONFLICT') {
              fixBtn = `<button type="button" class="btn btn-xs btn-primary" data-audit-fix="STP_CONFLICT">✓ Aktiver STP</button>`;
            } else if (f.code === 'TRUNK_BPDUGUARD') {
              fixBtn = `<button type="button" class="btn btn-xs" data-audit-fix="TRUNK_BPDUGUARD">Fjern BPDU Guard</button>`;
            } else if (f.code === 'ACCESS_NO_STP_EDGE') {
              fixBtn = `<button type="button" class="btn btn-xs" data-audit-fix="ACCESS_NO_STP_EDGE">+ PortFast &amp; BPDU Guard</button>`;
            } else if (f.code === 'MISSING_LAG') {
              fixBtn = `<button type="button" class="btn btn-xs btn-primary" data-audit-fix="MISSING_LAG">Sett channel-group</button>`;
            } else if (f.code === 'ERR_DISABLED') {
              fixBtn = `<button type="button" class="btn btn-xs btn-primary" data-audit-fix="ERR_DISABLED">⚡ Klargjør gjenåpning</button>`;
            }
            return `
              <div class="audit-item sev-${escapeHtml(f.severity)}">
                <div>
                  <strong>${escapeHtml(f.title)}:</strong> ${escapeHtml(f.detail)}
                </div>
                ${fixBtn}
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function bindAuditFixButtons(container, port) {
    container.querySelectorAll('[data-audit-fix]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.auditFix;
        const dialect = getEffectiveDialect();
        if (code === 'UNUSED_OPEN') {
          applyQuickTemplate('park-unused');
        } else if (code === 'STP_CONFLICT') {
          mutateSelectedPorts(cfg => { cfg.stpEnabled = true; }, true);
        } else if (code === 'TRUNK_BPDUGUARD') {
          mutateSelectedPorts(cfg => { cfg.bpduguard = ''; }, true);
        } else if (code === 'ACCESS_NO_STP_EDGE') {
          mutateSelectedPorts(cfg => {
            cfg.portfast = 'edge';
            cfg.bpduguard = 'enable';
          }, true);
        } else if (code === 'MISSING_LAG') {
          const desc = port.current.description || '';
          const guessGroup = /NODE-B|GW02/i.test(desc) ? '5' : /NODE-A|GW01/i.test(desc) ? '6' : '1';
          mutateSelectedPorts(cfg => {
            cfg.channelGroup = guessGroup;
            cfg.channelMode = dialect === 'smb' ? 'auto' : 'active';
          }, true);
        } else if (code === 'ERR_DISABLED') {
          mutateSelectedPorts(cfg => {
            cfg.bpduguard = '';
            cfg.shutdown = false;
          }, true);
        }
      });
    });
  }

  function renderPortEditor() {
    const port = getPrimaryPort();
    if (!port) {
      els.portEditorContainer.innerHTML = `<div class="cli-empty">Velg en port i switch-panelet over for å vise alle konfigurasjonsmuligheter.</div>`;
      return;
    }

    const dialect = getEffectiveDialect();
    const selectedPorts = getSelectedPorts();
    const isMulti = selectedPorts.length > 1;
    const cfg = port.current;
    const kind = port.meta.kind;
    const isSvi = kind === 'svi';
    const isPortChannel = kind === 'port-channel';
    const anyMod = selectedPorts.some(p => Parser.isPortModified(p, dialect));

    // Telemetry card (when show tech operational status is available)
    let telemetryHtml = '';
    if (!isMulti && port.telemetry) {
      const t = port.telemetry;
      const hasAnyTelemetry = t.linkState || t.lagSummary || t.stpState || t.rxBytes > 0 || t.txBytes > 0 || t.neighbors.length > 0;
      if (hasAnyTelemetry) {
        const nbrStr = t.neighbors.length > 0
          ? t.neighbors.map(n => `${n.proto}: ${n.systemName} (${n.remotePort})`).join(', ')
          : 'Ingen oppdaget';
        const linkBadge = t.linkState === 'up'
          ? `<span style="color:var(--green)">● UP (${escapeHtml(t.operSpeed || 'Auto')} Mbps ${escapeHtml(t.operDuplex || '')})</span>`
          : t.linkState === 'err-disabled'
            ? `<span style="color:var(--red)">✖ ERR-DISABLED (${escapeHtml(t.errDisableReason || 'bpdu')})</span>`
            : `<span style="color:var(--text-muted)">○ ${escapeHtml((t.linkState || 'ukjent').toUpperCase())}</span>`;

        telemetryHtml = `
          <div class="live-telemetry-box">
            <div class="live-kv">
              <span class="live-kv-label">Operasjonell Link (show tech)</span>
              <span class="live-kv-val">${linkBadge}</span>
            </div>
            ${t.mediaType ? `
            <div class="live-kv">
              <span class="live-kv-label">Medietype</span>
              <span class="live-kv-val">${escapeHtml(t.mediaType)}</span>
            </div>` : ''}
            <div class="live-kv">
              <span class="live-kv-label">LLDP / CDP Nabo</span>
              <span class="live-kv-val">${escapeHtml(nbrStr)}</span>
            </div>
            ${t.stpState ? `
            <div class="live-kv">
              <span class="live-kv-label">RSTP Tilstand</span>
              <span class="live-kv-val">${escapeHtml(t.stpState)}${t.stpRole ? ` / ${escapeHtml(t.stpRole)}` : ''}</span>
            </div>` : ''}
            ${t.lagSummary ? `
            <div class="live-kv">
              <span class="live-kv-label">Port-Channel Medlemmer</span>
              <span class="live-kv-val">${escapeHtml(t.lagSummary)}</span>
            </div>` : ''}
            ${(t.rxBytes > 0 || t.txBytes > 0) ? `
            <div class="live-kv">
              <span class="live-kv-label">Trafikk (RX / TX)</span>
              <span class="live-kv-val">↓ ${Parser.formatBytes(t.rxBytes)} &bull; ↑ ${Parser.formatBytes(t.txBytes)}</span>
            </div>` : ''}
          </div>
        `;
      }
    }

    // Copy-from-port dropdown options
    const copyOptions = state.model.interfaces
      .filter(p => p.id !== port.id && p.meta.kind === kind)
      .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.meta.shortLabel)}${p.current.description ? ` — ${escapeHtml(p.current.description.slice(0, 26))}` : ''}</option>`)
      .join('');

    const titleText = isMulti
      ? `interface range (${selectedPorts.length} porter: ${selectedPorts.map(p => p.meta.shortLabel).join(', ')})`
      : `interface ${port.name}`;

    const subtitleText = isMulti
      ? 'Alle endringer du gjør under legges på samtlige valgte porter samtidig.'
      : isSvi
        ? 'Lag 3 Switch Virtual Interface (SVI) / VLAN-konfigurasjon'
        : isPortChannel
          ? 'Logisk EtherChannel / Link Aggregation grensesnitt'
          : 'Fysisk switchport — endringer vises umiddelbart i CLI-vinduet til høyre';

    const voiceOptionsHtml = [
      `<option value="" ${!cfg.voiceVlan ? 'selected' : ''}>Ingen Voice VLAN</option>`,
      ...state.model.vlans
        .filter(v => v.id !== 1)
        .map(v => `<option value="${v.id}" ${String(cfg.voiceVlan) === String(v.id) ? 'selected' : ''}>VLAN ${v.id} — ${escapeHtml(v.name)}</option>`),
      `<option value="dot1p" ${cfg.voiceVlan === 'dot1p' ? 'selected' : ''}>dot1p (802.1p CoS tagget)</option>`,
      `<option value="untagged" ${cfg.voiceVlan === 'untagged' ? 'selected' : ''}>untagged</option>`
    ].join('');

    const isTrunkLike = cfg.mode === 'trunk' || cfg.mode === 'general';
    const isAccessLike = cfg.mode === 'access' || cfg.mode === 'default' || cfg.mode === 'dynamic-auto' || cfg.mode === 'dynamic-desirable';
    const isL3 = isSvi || cfg.mode === 'routed';

    const trunkSet = new Set(cfg.trunkVlans);
    const vlanChipsHtml = state.model.vlans
      .map(v => {
        const active = cfg.trunkAllowedAll || trunkSet.has(v.id);
        return `
          <span class="vlan-chip ${active ? 'active' : ''}" data-vlan-chip="${v.id}" title="Klikk for å skru VLAN ${v.id} (${escapeHtml(v.name)}) av/på på trunken">
            <strong>${v.id}</strong>
            <span>${escapeHtml(v.name.length > 16 ? v.name.slice(0, 15) + '…' : v.name)}</span>
          </span>
        `;
      })
      .join('');

    const matchingPo = cfg.channelGroup
      ? state.model.interfaces.find(p => p.meta.kind === 'port-channel' && String(p.meta.portIndex) === String(cfg.channelGroup))
      : null;

    els.portEditorContainer.innerHTML = `
      <div class="editor-top">
        <div>
          <h3 class="editor-title">${escapeHtml(titleText)}</h3>
          <p class="editor-meta-sub">${escapeHtml(subtitleText)}</p>
        </div>
        <div class="editor-top-actions">
          ${isMulti ? `<button type="button" class="btn btn-xs" id="btn-exit-multi">Kun ${escapeHtml(port.meta.shortLabel)} (Avslutt flervalg)</button>` : ''}
          ${copyOptions ? `
            <select id="copy-from-port-select" class="form-select" style="width:auto;padding:4px 8px;font-size:11.5px;">
              <option value="">📋 Kopier oppsett fra port...</option>
              ${copyOptions}
            </select>
          ` : ''}
          <button type="button" id="btn-revert-port" class="btn btn-xs btn-danger-ghost ${anyMod ? '' : 'hidden'}">
            ↺ Tilbakestill ${isMulti ? 'valgte porter' : 'port'}
          </button>
        </div>
      </div>

      ${telemetryHtml}
      <div id="editor-audit-container">${isMulti ? '' : buildAuditFindingsHtml(port)}</div>

      ${!isSvi ? `
      <div class="templates-bar">
        <span class="templates-label">⚡ Hurtigmaler:</span>
        <button type="button" class="btn btn-xs" data-tpl="client-voice">💻 Klient + Voice</button>
        <button type="button" class="btn btn-xs" data-tpl="access-clean">🔌 Access + STP Edge</button>
        <button type="button" class="btn btn-xs" data-tpl="hypervisor-trunk">🖥 Hypervisor Trunk</button>
        <button type="button" class="btn btn-xs" data-tpl="ap-trunk">📶 Wi-Fi AP Trunk</button>
        <button type="button" class="btn btn-xs" data-tpl="uplink-core">🖧 Uplink / Core Trunk</button>
        <button type="button" class="btn btn-xs" data-tpl="park-unused">🔒 Parkert / Ubrukt (SHUT)</button>
      </div>
      ` : ''}

      <div class="config-sections-grid">
        <!-- SECTION 1: Admin Status, Description & Port Mode -->
        <div class="cfg-section">
          <h4 class="cfg-section-title">1. Status, Beskrivelse &amp; Modus</h4>

          <div class="field">
            <label>Administrativ status</label>
            <div class="admin-state-row">
              <button type="button" id="btn-state-up" class="state-btn ${!cfg.shutdown ? 'up-active' : ''}">
                ● Aktiv (no shutdown)
              </button>
              <button type="button" id="btn-state-shut" class="state-btn ${cfg.shutdown ? 'shut-active' : ''}">
                ⊘ Stengt (shutdown)
              </button>
            </div>
          </div>

          <div class="field">
            <label for="fld-description">Beskrivelse (<code>description</code>)</label>
            <input
              type="text"
              id="fld-description"
              class="form-input"
              value="${escapeHtml(cfg.description)}"
              placeholder="${isMulti ? 'Felles beskrivelse for valgte porter...' : 'f.eks. Arbeidsplass_101 / Hypervisor-01 / WiFi_AP_01'}"
            />
            <span class="field-hint">${dialect === 'smb' ? 'SG300/SMB: Anførselstegn legges automatisk rundt mellomrom.' : 'IOS/IOS-XE: Ren tekst uten anførselstegn.'}</span>
          </div>

          ${!isSvi ? `
          <div class="field-row">
            <div class="field">
              <label for="fld-mode">Switchport-modus</label>
              <select id="fld-mode" class="form-select">
                <option value="access" ${cfg.mode === 'access' ? 'selected' : ''}>Access (utagget enkelt-VLAN)</option>
                <option value="trunk" ${cfg.mode === 'trunk' ? 'selected' : ''}>Trunk (802.1Q tagget)</option>
                <option value="general" ${cfg.mode === 'general' ? 'selected' : ''}>General (Cisco SMB hybrid)</option>
                <option value="dynamic-auto" ${cfg.mode === 'dynamic-auto' ? 'selected' : ''}>Dynamic Auto (DTP)</option>
                <option value="dynamic-desirable" ${cfg.mode === 'dynamic-desirable' ? 'selected' : ''}>Dynamic Desirable (DTP)</option>
                <option value="routed" ${cfg.mode === 'routed' ? 'selected' : ''}>Routed Lag 3 (no switchport)</option>
                <option value="default" ${cfg.mode === 'default' ? 'selected' : ''}>Switch-standard (uspesifisert)</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-encap">Trunk-innkapsling &amp; DTP</label>
              <select id="fld-encap" class="form-select" ${!isTrunkLike ? 'disabled' : ''}>
                <option value="" ${!cfg.trunkEncap ? 'selected' : ''}>Auto / Standard (802.1Q)</option>
                <option value="dot1q" ${cfg.trunkEncap === 'dot1q' ? 'selected' : ''}>dot1q (eldre IOS L3-svitsjer)</option>
                <option value="isl" ${cfg.trunkEncap === 'isl' ? 'selected' : ''}>isl</option>
              </select>
            </div>
          </div>

          <label class="checkbox-inline">
            <input type="checkbox" id="fld-nonegotiate" ${cfg.nonegotiate ? 'checked' : ''} />
            <span>Deaktiver DTP-forhandling (<code>switchport nonegotiate</code>)</span>
          </label>
          ` : `
          <div class="field">
            <label for="fld-vlan-name">VLAN-navn (<code>name</code> under interface vlan)</label>
            <input type="text" id="fld-vlan-name" class="form-input" value="${escapeHtml(cfg.vlanName)}" placeholder="f.eks. Klient_LAN" />
          </div>
          `}
        </div>

        <!-- SECTION 2: VLANs / Trunking OR L3 IPv4 -->
        ${!isL3 ? `
        <div class="cfg-section">
          <h4 class="cfg-section-title">
            <span>2. VLAN &amp; Trunk-konfigurasjon</span>
            <button type="button" class="btn btn-xs" id="btn-inline-new-vlan">+ Opprett VLAN</button>
          </h4>

          ${isAccessLike ? `
          <div class="field-row">
            <div class="field">
              <label for="fld-access-vlan">Access VLAN (Data)</label>
              <select id="fld-access-vlan" class="form-select">
                ${buildVlanOptionsHtml(cfg.accessVlan, true)}
              </select>
            </div>
            <div class="field">
              <label for="fld-voice-vlan">Voice VLAN (IP-telefoni)</label>
              <select id="fld-voice-vlan" class="form-select">
                ${voiceOptionsHtml}
              </select>
            </div>
          </div>
          ` : ''}

          ${isTrunkLike ? `
          <div class="field-row">
            <div class="field">
              <label for="fld-native-vlan">Native VLAN (Utagget)</label>
              <select id="fld-native-vlan" class="form-select">
                ${buildVlanOptionsHtml(cfg.nativeVlan, true)}
              </select>
            </div>
            <div class="field">
              <label for="fld-trunk-all">Tillatte VLAN på trunk</label>
              <select id="fld-trunk-all" class="form-select">
                <option value="custom" ${!cfg.trunkAllowedAll ? 'selected' : ''}>Kun valgte VLAN (Anbefalt)</option>
                <option value="all" ${cfg.trunkAllowedAll ? 'selected' : ''}>Alle VLAN (1–4094)</option>
              </select>
            </div>
          </div>

          <div class="field ${cfg.trunkAllowedAll ? 'hidden' : ''}" id="trunk-custom-box">
            <label for="fld-trunk-range">Tillatte VLAN-liste (f.eks. <code>60,103-105,500-502,600</code>)</label>
            <div style="display:flex;gap:5px;">
              <input
                type="text"
                id="fld-trunk-range"
                class="form-input"
                value="${escapeHtml(Parser.formatVlanRangeString(cfg.trunkVlans))}"
                placeholder="f.eks. 10,20,30-35,99"
              />
              <button type="button" class="btn btn-xs" id="btn-trunk-select-defined" title="Velg alle definerte VLAN (unntatt 1 og 999)">Alle def.</button>
              <button type="button" class="btn btn-xs" id="btn-trunk-clear" title="Fjern alle VLAN (none)">Tøm</button>
            </div>
            <span class="field-hint">Klikk på VLAN-brikkene under for å legge til / fjerne enkelt-VLAN i sanntid:</span>
            <div class="vlan-chips-wrap" id="trunk-vlan-chips">${vlanChipsHtml}</div>
          </div>
          ` : ''}
        </div>
        ` : ''}

        ${isL3 ? `
        <div class="cfg-section">
          <h4 class="cfg-section-title">2. Lag 3 IPv4, DHCP Relay &amp; VRF</h4>
          <div class="field-row">
            <div class="field">
              <label for="fld-ip-address">IPv4-adresse + maske (eller <code>/CIDR</code>)</label>
              <input
                type="text"
                id="fld-ip-address"
                class="form-input"
                value="${escapeHtml(cfg.ipAddress)}"
                placeholder="f.eks. 192.0.2.10 255.255.255.0 eller 192.0.2.10/24"
                ${cfg.ipDhcp === 'enabled' ? 'disabled' : ''}
              />
            </div>
            <div class="field">
              <label for="fld-ip-dhcp">DHCP-adresse innhenting</label>
              <select id="fld-ip-dhcp" class="form-select">
                <option value="default" ${cfg.ipDhcp === 'default' ? 'selected' : ''}>Statisk / Standard</option>
                <option value="enabled" ${cfg.ipDhcp === 'enabled' ? 'selected' : ''}>DHCP-klient (ip address dhcp)</option>
                <option value="disabled" ${cfg.ipDhcp === 'disabled' ? 'selected' : ''}>Eksplisitt av (no ip address dhcp)</option>
              </select>
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label for="fld-helpers">DHCP Relay (<code>ip helper-address</code>, kommasep.)</label>
              <input
                type="text"
                id="fld-helpers"
                class="form-input"
                value="${escapeHtml(cfg.helperAddresses.join(', '))}"
                placeholder="f.eks. 192.0.2.50, 192.0.2.51"
              />
            </div>
            <div class="field">
              <label for="fld-vrf">VRF (<code>vrf forwarding</code>)</label>
              <input type="text" id="fld-vrf" class="form-input" value="${escapeHtml(cfg.vrf)}" placeholder="Valgfritt VRF-navn" />
            </div>
          </div>

          <div class="check-grid">
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-no-redirects" ${cfg.ipRedirects === 'disabled' ? 'checked' : ''} />
              <span><code>no ip redirects</code></span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-no-proxyarp" ${cfg.ipProxyArp === 'disabled' ? 'checked' : ''} />
              <span><code>no ip proxy-arp</code></span>
            </label>
          </div>
        </div>
        ` : ''}

        ${!isSvi ? `
        <!-- SECTION 3: Spanning Tree & EtherChannel (LAG) -->
        <div class="cfg-section">
          <h4 class="cfg-section-title">3. Spanning Tree (STP) &amp; LAG (EtherChannel)</h4>

          <div class="field-row">
            <div class="field">
              <label for="fld-portfast">PortFast</label>
              <select id="fld-portfast" class="form-select">
                <option value="" ${!cfg.portfast ? 'selected' : ''}>Standard (Av)</option>
                <option value="edge" ${cfg.portfast === 'edge' ? 'selected' : ''}>PortFast (Access / Edge)</option>
                <option value="trunk" ${cfg.portfast === 'trunk' ? 'selected' : ''}>PortFast Trunk (Server/AP)</option>
                <option value="disable" ${cfg.portfast === 'disable' ? 'selected' : ''}>Eksplisitt disable</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-bpduguard">BPDU Guard</label>
              <select id="fld-bpduguard" class="form-select">
                <option value="" ${!cfg.bpduguard ? 'selected' : ''}>Global / Standard</option>
                <option value="enable" ${cfg.bpduguard === 'enable' ? 'selected' : ''}>Enable (steng ved BPDU)</option>
                <option value="disable" ${cfg.bpduguard === 'disable' ? 'selected' : ''}>Disable</option>
              </select>
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label for="fld-stp-guard">STP Guard &amp; BPDU Filter</label>
              <select id="fld-stp-guard" class="form-select">
                <option value="" ${!cfg.stpGuard ? 'selected' : ''}>Ingen Root/Loop Guard</option>
                <option value="root" ${cfg.stpGuard === 'root' ? 'selected' : ''}>Root Guard (guard root)</option>
                <option value="loop" ${cfg.stpGuard === 'loop' ? 'selected' : ''}>Loop Guard (guard loop)</option>
                <option value="none" ${cfg.stpGuard === 'none' ? 'selected' : ''}>Guard None</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-bpdufilter">BPDU Filter</label>
              <select id="fld-bpdufilter" class="form-select">
                <option value="" ${!cfg.bpdufilter ? 'selected' : ''}>Standard</option>
                <option value="enable" ${cfg.bpdufilter === 'enable' ? 'selected' : ''}>Enable</option>
                <option value="disable" ${cfg.bpdufilter === 'disable' ? 'selected' : ''}>Disable</option>
              </select>
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label for="fld-stp-cost">STP Cost (valgfritt)</label>
              <input type="number" id="fld-stp-cost" class="form-input" min="1" value="${escapeHtml(cfg.stpCost)}" placeholder="Auto" />
            </div>
            <div class="field">
              <label for="fld-stp-prio">STP Port-Priority</label>
              <input type="number" id="fld-stp-prio" class="form-input" step="16" min="0" max="240" value="${escapeHtml(cfg.stpPriority)}" placeholder="128" />
            </div>
          </div>

          <label class="checkbox-inline">
            <input type="checkbox" id="fld-stp-enabled" ${cfg.stpEnabled ? 'checked' : ''} />
            <span>Spanning Tree aktiv på port (fjern hake for <code>spanning-tree disable</code> på SG300)</span>
          </label>

          ${!isPortChannel ? `
          <div class="field-row" style="padding-top:4px;border-top:1px dashed var(--border);">
            <div class="field">
              <label for="fld-channel-group">EtherChannel / LAG Gruppe</label>
              <div style="display:flex;gap:5px;">
                <input
                  type="number"
                  id="fld-channel-group"
                  class="form-input"
                  min="1"
                  max="64"
                  value="${escapeHtml(cfg.channelGroup)}"
                  placeholder="Ingen (1–64)"
                />
                ${cfg.channelGroup ? `
                  <button type="button" class="btn btn-xs" id="btn-jump-po" title="${matchingPo ? `Gå til ${matchingPo.name}` : `Opprett Port-channel${cfg.channelGroup}`}">
                    ${matchingPo ? `→ Po${escapeHtml(cfg.channelGroup)}` : `+ Po${escapeHtml(cfg.channelGroup)}`}
                  </button>
                ` : ''}
              </div>
            </div>
            <div class="field">
              <label for="fld-channel-mode">LAG Protokoll / Modus</label>
              <select id="fld-channel-mode" class="form-select" ${!cfg.channelGroup ? 'disabled' : ''}>
                <option value="active" ${cfg.channelMode === 'active' ? 'selected' : ''}>active (IOS LACP aktiv)</option>
                <option value="passive" ${cfg.channelMode === 'passive' ? 'selected' : ''}>passive (IOS LACP passiv)</option>
                <option value="auto" ${cfg.channelMode === 'auto' ? 'selected' : ''}>auto (SG300 LACP / IOS PAgP)</option>
                <option value="on" ${cfg.channelMode === 'on' ? 'selected' : ''}>on (Statisk LAG uten LACP)</option>
                <option value="desirable" ${cfg.channelMode === 'desirable' ? 'selected' : ''}>desirable (IOS PAgP)</option>
              </select>
            </div>
          </div>
          ` : ''}
        </div>

        <!-- SECTION 4: Physical Layer, PoE & Discovery -->
        <div class="cfg-section">
          <h4 class="cfg-section-title">4. Fysisk (Lag 1), PoE &amp; Nabooppdagelse</h4>

          <div class="field-row">
            <div class="field">
              <label for="fld-speed">Hastighet (<code>speed</code>)</label>
              <select id="fld-speed" class="form-select">
                <option value="" ${!cfg.speed ? 'selected' : ''}>Auto (Standard)</option>
                <option value="auto" ${cfg.speed === 'auto' ? 'selected' : ''}>auto (eksplisitt)</option>
                <option value="10" ${cfg.speed === '10' ? 'selected' : ''}>10 Mbps</option>
                <option value="100" ${cfg.speed === '100' ? 'selected' : ''}>100 Mbps</option>
                <option value="1000" ${cfg.speed === '1000' ? 'selected' : ''}>1000 Mbps (1G)</option>
                <option value="2500" ${cfg.speed === '2500' ? 'selected' : ''}>2500 Mbps (2.5G mGig)</option>
                <option value="10000" ${cfg.speed === '10000' ? 'selected' : ''}>10000 Mbps (10G)</option>
                <option value="nonegotiate" ${cfg.speed === 'nonegotiate' ? 'selected' : ''}>nonegotiate (SFP)</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-duplex">Duplex (<code>duplex</code>)</label>
              <select id="fld-duplex" class="form-select">
                <option value="" ${!cfg.duplex ? 'selected' : ''}>Auto (Standard)</option>
                <option value="auto" ${cfg.duplex === 'auto' ? 'selected' : ''}>auto (eksplisitt)</option>
                <option value="full" ${cfg.duplex === 'full' ? 'selected' : ''}>full</option>
                <option value="half" ${cfg.duplex === 'half' ? 'selected' : ''}>half</option>
              </select>
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label for="fld-poe">PoE / Power Inline</label>
              <select id="fld-poe" class="form-select">
                <option value="" ${!cfg.poe ? 'selected' : ''}>Standard (PoE Auto)</option>
                <option value="auto" ${cfg.poe === 'auto' ? 'selected' : ''}>power inline auto</option>
                <option value="never" ${cfg.poe === 'never' ? 'selected' : ''}>power inline never (PoE av)</option>
                <option value="static" ${cfg.poe === 'static' ? 'selected' : ''}>power inline static (Reservert)</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-flowcontrol">Flowcontrol &amp; MTU</label>
              <div style="display:flex;gap:5px;">
                <select id="fld-flowcontrol" class="form-select">
                  <option value="" ${!cfg.flowcontrol ? 'selected' : ''}>Flow: Av/Std</option>
                  <option value="auto" ${cfg.flowcontrol === 'auto' ? 'selected' : ''}>auto (SG300)</option>
                  <option value="on" ${cfg.flowcontrol === 'on' ? 'selected' : ''}>on</option>
                  <option value="receive on" ${cfg.flowcontrol === 'receive on' ? 'selected' : ''}>receive on (IOS)</option>
                  <option value="receive desired" ${cfg.flowcontrol === 'receive desired' ? 'selected' : ''}>receive desired</option>
                </select>
                <input type="number" id="fld-mtu" class="form-input" style="width:86px;" value="${escapeHtml(cfg.mtu)}" placeholder="MTU" title="MTU i bytes (f.eks. 1500 eller 9198)" />
              </div>
            </div>
          </div>

          <div class="check-grid">
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-lldp-tx" ${cfg.lldpTx ? 'checked' : ''} />
              <span>LLDP Transmit</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-lldp-rx" ${cfg.lldpRx ? 'checked' : ''} />
              <span>LLDP Receive</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-cdp" ${cfg.cdpEnable ? 'checked' : ''} />
              <span>CDP Enable</span>
            </label>
          </div>
        </div>

        <!-- SECTION 5: Security, Port-Security, Snooping & 802.1X -->
        <div class="cfg-section span-full">
          <h4 class="cfg-section-title">5. Portsikkerhet, DHCP/ARP-Trust, Storm-Control &amp; 802.1X</h4>

          <div class="check-grid">
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-protected" ${cfg.protectedPort ? 'checked' : ''} />
              <span>Protected Port (isoler L2)</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-dhcp-trust" ${cfg.dhcpSnoopingTrust ? 'checked' : ''} />
              <span>DHCP Snooping Trust</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-arp-trust" ${cfg.arpInspectionTrust ? 'checked' : ''} />
              <span>ARP Inspection Trust</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-ipsg" ${cfg.ipSourceGuard ? 'checked' : ''} />
              <span>IP Source Guard (<code>ip verify source</code>)</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-portsec" ${cfg.portSecurity ? 'checked' : ''} />
              <span>Port-Security aktiv</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="fld-portsec-sticky" ${cfg.portSecuritySticky ? 'checked' : ''} ${!cfg.portSecurity ? 'disabled' : ''} />
              <span>Sticky MAC-læring</span>
            </label>
          </div>

          <div class="field-row" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));">
            <div class="field">
              <label for="fld-portsec-max">Port-Sec Maks MAC</label>
              <input type="number" id="fld-portsec-max" class="form-input" min="1" max="128" value="${escapeHtml(cfg.portSecurityMax)}" placeholder="1" ${!cfg.portSecurity ? 'disabled' : ''} />
            </div>
            <div class="field">
              <label for="fld-portsec-viol">Port-Sec Bruddhandling</label>
              <select id="fld-portsec-viol" class="form-select" ${!cfg.portSecurity ? 'disabled' : ''}>
                <option value="" ${!cfg.portSecurityViolation ? 'selected' : ''}>Standard (shutdown)</option>
                <option value="restrict" ${cfg.portSecurityViolation === 'restrict' ? 'selected' : ''}>restrict (logg + dropp)</option>
                <option value="protect" ${cfg.portSecurityViolation === 'protect' ? 'selected' : ''}>protect (stille dropp)</option>
                <option value="shutdown" ${cfg.portSecurityViolation === 'shutdown' ? 'selected' : ''}>shutdown (err-disable)</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-dot1x">802.1X / MAB Autentisering</label>
              <select id="fld-dot1x" class="form-select">
                <option value="off" ${cfg.dot1x === 'off' ? 'selected' : ''}>Av</option>
                <option value="dot1x-mab" ${cfg.dot1x === 'dot1x-mab' ? 'selected' : ''}>802.1X + MAB fallback</option>
                <option value="dot1x-only" ${cfg.dot1x === 'dot1x-only' ? 'selected' : ''}>Kun 802.1X</option>
                <option value="mab-only" ${cfg.dot1x === 'mab-only' ? 'selected' : ''}>Kun MAB</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-dot1x-hostmode">802.1X Host-Mode</label>
              <select id="fld-dot1x-hostmode" class="form-select" ${cfg.dot1x === 'off' ? 'disabled' : ''}>
                <option value="" ${!cfg.dot1xHostMode ? 'selected' : ''}>Standard</option>
                <option value="multi-domain" ${cfg.dot1xHostMode === 'multi-domain' ? 'selected' : ''}>multi-domain (PC + IP-tlf)</option>
                <option value="multi-auth" ${cfg.dot1xHostMode === 'multi-auth' ? 'selected' : ''}>multi-auth</option>
                <option value="single-host" ${cfg.dot1xHostMode === 'single-host' ? 'selected' : ''}>single-host</option>
                <option value="multi-host" ${cfg.dot1xHostMode === 'multi-host' ? 'selected' : ''}>multi-host</option>
              </select>
            </div>
            <div class="field">
              <label for="fld-dhcp-rate">DHCP Snooping Limit (pps)</label>
              <input type="number" id="fld-dhcp-rate" class="form-input" min="1" value="${escapeHtml(cfg.dhcpSnoopingRate)}" placeholder="f.eks. 15" />
            </div>
            <div class="field">
              <label for="fld-storm-bcast">Storm-Control Broadcast (%)</label>
              <input type="text" id="fld-storm-bcast" class="form-input" value="${escapeHtml(cfg.stormBroadcast)}" placeholder="f.eks. 5.00" />
            </div>
          </div>
        </div>
        ` : ''}

        <!-- SECTION 6: Custom / Extra CLI Lines -->
        <div class="cfg-section span-full">
          <h4 class="cfg-section-title">6. Ekstra / Spesifikke CLI-kommandoer på porten (QoS, ACL, Service-Policy m.m.)</h4>
          <div class="field">
            <textarea
              id="fld-custom-lines"
              class="form-input"
              rows="2"
              style="font-family:var(--code-font);font-size:12px;"
              placeholder="Én underkommando per linje, f.eks.: service-policy input AUTOQOS-SRND4-CISCOPHONE-POLICY"
            >${escapeHtml(cfg.customLines.join('\n'))}</textarea>
          </div>
        </div>
      </div>
    `;

    bindPortEditorEvents(port);
  }

  function bindPortEditorEvents(port) {
    const container = els.portEditorContainer;
    bindAuditFixButtons(container, port);

    const exitMultiBtn = document.getElementById('btn-exit-multi');
    if (exitMultiBtn) {
      exitMultiBtn.addEventListener('click', () => {
        state.multiSelectMode = false;
        els.btnMultiselectToggle.classList.remove('active-toggle');
        els.btnMultiselectToggle.textContent = '☑ Flervalg: Av';
        state.selectedPortIds.clear();
        state.selectedPortIds.add(port.id);
        renderAll();
      });
    }

    const revertBtn = document.getElementById('btn-revert-port');
    if (revertBtn) {
      revertBtn.addEventListener('click', () => {
        for (const p of getSelectedPorts()) {
          p.current = Parser.clonePortConfig(p.original);
        }
        renderAll();
        showToast('Tilbakestilt til opprinnelig portkonfigurasjon');
      });
    }

    const copySelect = document.getElementById('copy-from-port-select');
    if (copySelect) {
      copySelect.addEventListener('change', () => {
        const srcPort = state.model.interfaces.find(p => p.id === copySelect.value);
        if (!srcPort) return;
        mutateSelectedPorts((cfg) => {
          const keepDesc = cfg.description;
          const copied = Parser.clonePortConfig(srcPort.current);
          Object.assign(cfg, copied);
          if (keepDesc) cfg.description = keepDesc;
        }, true);
        showToast(`Kopierte portkonfigurasjon fra ${srcPort.meta.shortLabel}`);
      });
    }

    container.querySelectorAll('[data-tpl]').forEach(btn => {
      btn.addEventListener('click', () => applyQuickTemplate(btn.dataset.tpl));
    });

    const inlineNewVlanBtn = document.getElementById('btn-inline-new-vlan');
    if (inlineNewVlanBtn) {
      inlineNewVlanBtn.addEventListener('click', openAddVlanModal);
    }

    // Admin state buttons
    const upBtn = document.getElementById('btn-state-up');
    const shutBtn = document.getElementById('btn-state-shut');
    if (upBtn && shutBtn) {
      upBtn.addEventListener('click', () => mutateSelectedPorts(c => { c.shutdown = false; }, true));
      shutBtn.addEventListener('click', () => mutateSelectedPorts(c => { c.shutdown = true; }, true));
    }

    // Text input helper (live updates without destroying active DOM element!)
    const bindLiveText = (id, setter) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        mutateSelectedPorts(c => setter(c, el.value), false);
      });
    };

    bindLiveText('fld-description', (c, v) => { c.description = v; });
    bindLiveText('fld-vlan-name', (c, v) => { c.vlanName = v; });
    bindLiveText('fld-ip-address', (c, v) => { c.ipAddress = v; });
    bindLiveText('fld-vrf', (c, v) => { c.vrf = v.trim(); });
    bindLiveText('fld-helpers', (c, v) => {
      c.helperAddresses = v.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
    });
    bindLiveText('fld-stp-cost', (c, v) => { c.stpCost = v.trim(); });
    bindLiveText('fld-stp-prio', (c, v) => { c.stpPriority = v.trim(); });
    bindLiveText('fld-mtu', (c, v) => { c.mtu = v.trim(); });
    bindLiveText('fld-portsec-max', (c, v) => { c.portSecurityMax = v.trim(); });
    bindLiveText('fld-dhcp-rate', (c, v) => { c.dhcpSnoopingRate = v.trim(); });
    bindLiveText('fld-storm-bcast', (c, v) => { c.stormBroadcast = v.trim(); });
    bindLiveText('fld-custom-lines', (c, v) => {
      c.customLines = v.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    });

    // Select & Checkbox helpers
    const bindSelect = (id, setter, rebuild = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        mutateSelectedPorts(c => setter(c, el.value), rebuild);
      });
    };

    const bindCheck = (id, setter, rebuild = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        mutateSelectedPorts(c => setter(c, el.checked), rebuild);
      });
    };

    bindSelect('fld-mode', (c, v) => {
      c.mode = v;
      if ((v === 'trunk' || v === 'general') && c.trunkAllowedAll && c.trunkVlans.length === 0) {
        // Keep trunkAllowedAll unless user narrows it
      }
    }, true);

    bindSelect('fld-encap', (c, v) => { c.trunkEncap = v; });
    bindCheck('fld-nonegotiate', (c, v) => { c.nonegotiate = v; });
    bindSelect('fld-access-vlan', (c, v) => { c.accessVlan = Number(v) || 1; });
    bindSelect('fld-voice-vlan', (c, v) => { c.voiceVlan = v; });
    bindSelect('fld-native-vlan', (c, v) => { c.nativeVlan = Number(v) || 1; });
    bindSelect('fld-trunk-all', (c, v) => {
      if (v === 'all') {
        c.trunkAllowedAll = true;
      } else {
        c.trunkAllowedAll = false;
        if (c.trunkVlans.length === 0) {
          c.trunkVlans = state.model.vlans.filter(x => x.id > 1 && x.id !== 999).map(x => x.id);
        }
      }
    }, true);

    // Trunk range input + interactive chips
    const trunkRangeEl = document.getElementById('fld-trunk-range');
    if (trunkRangeEl) {
      trunkRangeEl.addEventListener('input', () => {
        const parsed = Parser.parseVlanRangeString(trunkRangeEl.value);
        // Ensure any typed new VLAN IDs appear in switch VLAN list too
        for (const vid of parsed) {
          if (!state.model.vlans.some(v => v.id === vid)) {
            state.model.vlans.push({ id: vid, name: `VLAN${String(vid).padStart(4, '0')}`, fromConfig: false });
            state.model.vlans.sort((a, b) => a.id - b.id);
          }
        }
        mutateSelectedPorts(c => {
          c.trunkAllowedAll = false;
          c.trunkVlans = parsed;
        }, false);
        // Sync chip active highlights without losing input focus
        const chipSet = new Set(parsed);
        container.querySelectorAll('[data-vlan-chip]').forEach(chip => {
          chip.classList.toggle('active', chipSet.has(Number(chip.dataset.vlanChip)));
        });
      });
    }

    const btnTrunkAllDef = document.getElementById('btn-trunk-select-defined');
    if (btnTrunkAllDef) {
      btnTrunkAllDef.addEventListener('click', () => {
        const allDef = state.model.vlans.filter(v => v.id > 1 && v.id !== 999).map(v => v.id);
        mutateSelectedPorts(c => {
          c.trunkAllowedAll = false;
          c.trunkVlans = allDef;
        }, true);
      });
    }

    const btnTrunkClear = document.getElementById('btn-trunk-clear');
    if (btnTrunkClear) {
      btnTrunkClear.addEventListener('click', () => {
        mutateSelectedPorts(c => {
          c.trunkAllowedAll = false;
          c.trunkVlans = [];
        }, true);
      });
    }

    container.querySelectorAll('[data-vlan-chip]').forEach(chip => {
      chip.addEventListener('click', () => {
        const vid = Number(chip.dataset.vlanChip);
        mutateSelectedPorts(c => {
          const base = c.trunkAllowedAll ? state.model.vlans.map(v => v.id) : [...c.trunkVlans];
          const set = new Set(base);
          if (set.has(vid)) set.delete(vid);
          else set.add(vid);
          c.trunkAllowedAll = false;
          c.trunkVlans = Array.from(set).sort((a, b) => a - b);
        }, true);
      });
    });

    // L3 controls
    bindSelect('fld-ip-dhcp', (c, v) => {
      c.ipDhcp = v;
      if (v === 'enabled') c.ipAddress = '';
    }, true);
    bindCheck('fld-no-redirects', (c, v) => { c.ipRedirects = v ? 'disabled' : 'default'; });
    bindCheck('fld-no-proxyarp', (c, v) => { c.ipProxyArp = v ? 'disabled' : 'default'; });

    // STP & LAG controls
    bindSelect('fld-portfast', (c, v) => { c.portfast = v; });
    bindSelect('fld-bpduguard', (c, v) => { c.bpduguard = v; });
    bindSelect('fld-stp-guard', (c, v) => { c.stpGuard = v; });
    bindSelect('fld-bpdufilter', (c, v) => { c.bpdufilter = v; });
    bindCheck('fld-stp-enabled', (c, v) => { c.stpEnabled = v; });

    const cgInput = document.getElementById('fld-channel-group');
    if (cgInput) {
      cgInput.addEventListener('change', () => {
        const val = cgInput.value.trim();
        const dialect = getEffectiveDialect();
        mutateSelectedPorts(c => {
          c.channelGroup = val;
          if (val && !c.channelMode) {
            c.channelMode = dialect === 'smb' ? 'auto' : 'active';
          }
        }, true);
      });
    }
    bindSelect('fld-channel-mode', (c, v) => { c.channelMode = v; });

    const jumpPoBtn = document.getElementById('btn-jump-po');
    if (jumpPoBtn) {
      jumpPoBtn.addEventListener('click', () => {
        const num = port.current.channelGroup;
        if (!num) return;
        let po = state.model.interfaces.find(p => p.meta.kind === 'port-channel' && String(p.meta.portIndex) === String(num));
        if (!po) {
          po = createNewInterface(`Port-channel${num}`);
        }
        state.selectedPortIds.clear();
        state.selectedPortIds.add(po.id);
        state.primaryPortId = po.id;
        renderAll();
      });
    }

    // Physical & PoE
    bindSelect('fld-speed', (c, v) => { c.speed = v; });
    bindSelect('fld-duplex', (c, v) => { c.duplex = v; });
    bindSelect('fld-poe', (c, v) => { c.poe = v; });
    bindSelect('fld-flowcontrol', (c, v) => { c.flowcontrol = v; });
    bindCheck('fld-lldp-tx', (c, v) => { c.lldpTx = v; });
    bindCheck('fld-lldp-rx', (c, v) => { c.lldpRx = v; });
    bindCheck('fld-cdp', (c, v) => { c.cdpEnable = v; });

    // Security & 802.1X
    bindCheck('fld-protected', (c, v) => { c.protectedPort = v; });
    bindCheck('fld-dhcp-trust', (c, v) => { c.dhcpSnoopingTrust = v; });
    bindCheck('fld-arp-trust', (c, v) => { c.arpInspectionTrust = v; });
    bindCheck('fld-ipsg', (c, v) => { c.ipSourceGuard = v; });
    bindCheck('fld-portsec', (c, v) => { c.portSecurity = v; }, true);
    bindCheck('fld-portsec-sticky', (c, v) => { c.portSecuritySticky = v; });
    bindSelect('fld-portsec-viol', (c, v) => { c.portSecurityViolation = v; });
    bindSelect('fld-dot1x', (c, v) => { c.dot1x = v; }, true);
    bindSelect('fld-dot1x-hostmode', (c, v) => { c.dot1xHostMode = v; });
  }

  function highlightCiscoCli(text) {
    return text
      .split('\n')
      .map(line => {
        const esc = escapeHtml(line);
        const trimmed = line.trim();
        if (trimmed.startsWith('!') || trimmed === '') {
          return `<span class="cli-comment">${esc}</span>`;
        }
        if (/^(?:interface\s+|vlan\s+database|vlan\s+\d+|configure\s+terminal|end$|copy\s+running|write\s+memory)/i.test(trimmed)) {
          return `<span class="cli-iface">${esc}</span>`;
        }
        if (/^no\s+/i.test(trimmed) || trimmed === 'shutdown') {
          return `<span class="cli-no">${esc}</span>`;
        }
        return esc;
      })
      .join('\n');
  }

  function renderOutputPane() {
    if (!state.model) return;
    const dialect = getEffectiveDialect();
    const mode = state.outputMode;

    if (mode === 'delta' || mode === 'rollback') {
      const isRollback = mode === 'rollback';
      const res = Parser.generatePasteCli(state.model, dialect, {
        ...state.options,
        rollback: isRollback
      });

      state.lastGeneratedCliText = res.text;
      if (!res.text) {
        els.outputStats.textContent = isRollback
          ? 'Ingen endringer å rulle tilbake ennå'
          : 'Gjør en endring på en port for å generere paste-klar CLI';
        els.cliOutput.innerHTML = `<div class="cli-empty">${
          isRollback
            ? 'Ingen Rollback CLI nødvendig — ingen porter er endret fra originalkonfigurasjonen.'
            : '✓ Ingen ventende endringer.\n\nVelg en port i svitsj-panelet og endre VLAN, modus, beskrivelse, STP, PoE eller LAG — så genereres eksakt Cisco CLI her i sanntid.'
        }</div>`;
      } else {
        els.outputStats.textContent = `${res.modifiedPortsCount} grensesnitt • ${res.text.split('\n').length} CLI-linjer (${isRollback ? 'Rollback' : 'Klar til paste'})`;
        els.cliOutput.innerHTML = highlightCiscoCli(res.text);
      }
    } else if (mode === 'stanza') {
      const port = getPrimaryPort();
      if (!port) {
        state.lastGeneratedCliText = '';
        els.cliOutput.innerHTML = `<div class="cli-empty">Ingen port valgt.</div>`;
        return;
      }
      const stanza = Parser.renderFullInterfaceStanza(port, dialect);
      state.lastGeneratedCliText = stanza;
      els.outputStats.textContent = `Komplett resulterende konfigurasjon for ${port.name}`;
      els.cliOutput.innerHTML = highlightCiscoCli(stanza);
    } else if (mode === 'diff') {
      const diffs = Parser.generateInterfaceDiffs(state.model, dialect);
      if (diffs.length === 0) {
        state.lastGeneratedCliText = '';
        els.outputStats.textContent = 'Ingen forskjeller mellom original og nåværende tilstand';
        els.cliOutput.innerHTML = `<div class="cli-empty">Ingen endringer å vise i Diff-visning ennå.</div>`;
      } else {
        els.outputStats.textContent = `Viser Før/Etter-diff for ${diffs.length} endrede grensesnitt`;
        const plainLines = [];
        const htmlBlocks = diffs.map(d => {
          return d.lines
            .map(l => {
              plainLines.push(l.text);
              if (l.type === 'header') return `<span class="diff-hdr">${escapeHtml(l.text)}</span>`;
              if (l.type === 'added') return `<span class="diff-add">${escapeHtml(l.text)}</span>`;
              if (l.type === 'removed') return `<span class="diff-rem">${escapeHtml(l.text)}</span>`;
              return `<span class="diff-ctx">${escapeHtml(l.text)}</span>`;
            })
            .join('');
        });
        state.lastGeneratedCliText = plainLines.join('\n');
        els.cliOutput.innerHTML = htmlBlocks.join('\n');
      }
    }
  }

  function createNewInterface(rawName) {
    const meta = Parser.classifyInterfaceName(rawName);
    const cfg = Parser.createDefaultPortConfig(meta.kind);
    const newPort = {
      id: rawName.toLowerCase(),
      name: rawName,
      meta,
      telemetry: null,
      original: Parser.clonePortConfig(cfg),
      current: Parser.clonePortConfig(cfg),
      isNew: true
    };
    state.model.interfaces.push(newPort);
    state.model.interfaces.sort((a, b) => {
      if (a.meta.sortGroup !== b.meta.sortGroup) return a.meta.sortGroup - b.meta.sortGroup;
      return (a.meta.portIndex || 0) - (b.meta.portIndex || 0);
    });
    return newPort;
  }

  function openModal(title, bodyHtml) {
    els.modalTitle.textContent = title;
    els.modalBody.innerHTML = bodyHtml;
    els.modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    els.modalBackdrop.classList.add('hidden');
    els.modalBody.innerHTML = '';
  }

  function openAddVlanModal() {
    openModal(
      'Opprett nytt VLAN',
      `
        <div class="field">
          <label for="modal-vlan-id">VLAN ID (2–4094)</label>
          <input type="number" id="modal-vlan-id" class="form-input" min="2" max="4094" placeholder="f.eks. 250" />
        </div>
        <div class="field">
          <label for="modal-vlan-name">VLAN-navn</label>
          <input type="text" id="modal-vlan-name" class="form-input" placeholder="f.eks. Gjestenett_Kurs" />
        </div>
        <label class="checkbox-inline">
          <input type="checkbox" id="modal-assign-selected" checked />
          <span>Sett også dette VLAN-et på valgt(e) port(er) nå</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
          <button type="button" class="btn" id="modal-cancel-btn">Avbryt</button>
          <button type="button" class="btn btn-primary" id="modal-save-vlan-btn">Opprett VLAN</button>
        </div>
      `
    );

    const idEl = document.getElementById('modal-vlan-id');
    const nameEl = document.getElementById('modal-vlan-name');
    idEl.focus();

    document.getElementById('modal-cancel-btn').addEventListener('click', closeModal);
    document.getElementById('modal-save-vlan-btn').addEventListener('click', () => {
      const vid = Number(idEl.value);
      const vname = nameEl.value.trim() || `VLAN${String(vid).padStart(4, '0')}`;
      const assignNow = document.getElementById('modal-assign-selected').checked;

      if (!vid || vid < 2 || vid > 4094) {
        showToast('Oppgi gyldig VLAN ID mellom 2 og 4094');
        return;
      }

      const existing = state.model.vlans.find(v => v.id === vid);
      if (existing) {
        existing.name = vname;
      } else {
        state.model.vlans.push({ id: vid, name: vname, fromConfig: false });
        state.model.vlans.sort((a, b) => a.id - b.id);
      }

      if (assignNow) {
        for (const p of getSelectedPorts()) {
          if (p.meta.kind === 'svi') continue;
          if (p.current.mode === 'trunk' || p.current.mode === 'general') {
            if (!p.current.trunkAllowedAll && !p.current.trunkVlans.includes(vid)) {
              p.current.trunkVlans = [...p.current.trunkVlans, vid].sort((a, b) => a - b);
            }
          } else {
            p.current.mode = 'access';
            p.current.accessVlan = vid;
          }
        }
      }

      closeModal();
      renderAll();
      showToast(`VLAN ${vid} (${vname}) lagt til!`);
    });
  }

  function openAddLagModal() {
    const dialect = getEffectiveDialect();
    openModal(
      'Opprett Port-Channel (LAG) eller SVI',
      `
        <div class="field">
          <label for="modal-if-type">Grensesnitttype</label>
          <select id="modal-if-type" class="form-select">
            <option value="po">Port-channel (EtherChannel / LAG)</option>
            <option value="svi">VLAN SVI (Lag 3 interface vlan)</option>
          </select>
        </div>
        <div class="field">
          <label for="modal-if-num">Nummer (Port-channel 1–64 eller VLAN 1–4094)</label>
          <input type="number" id="modal-if-num" class="form-input" min="1" max="4094" placeholder="f.eks. 3" />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
          <button type="button" class="btn" id="modal-cancel-if">Avbryt</button>
          <button type="button" class="btn btn-primary" id="modal-save-if">Opprett grensesnitt</button>
        </div>
      `
    );

    const numEl = document.getElementById('modal-if-num');
    numEl.focus();
    document.getElementById('modal-cancel-if').addEventListener('click', closeModal);
    document.getElementById('modal-save-if').addEventListener('click', () => {
      const type = document.getElementById('modal-if-type').value;
      const num = Number(numEl.value);
      if (!num || num < 1 || (type === 'po' && num > 64) || num > 4094) {
        showToast('Ugyldig grensesnittnummer');
        return;
      }
      const ifName = type === 'po'
        ? `Port-channel${num}`
        : dialect === 'smb'
          ? `vlan ${num}`
          : `Vlan${num}`;

      let target = state.model.interfaces.find(p => p.id === ifName.toLowerCase());
      if (!target) {
        target = createNewInterface(ifName);
        if (type === 'svi' && !state.model.vlans.some(v => v.id === num)) {
          state.model.vlans.push({ id: num, name: `VLAN${String(num).padStart(4, '0')}`, fromConfig: false });
          state.model.vlans.sort((a, b) => a.id - b.id);
        }
      }
      state.selectedPortIds.clear();
      state.selectedPortIds.add(target.id);
      state.primaryPortId = target.id;
      closeModal();
      renderAll();
      showToast(`Opprettet ${target.name}`);
    });
  }

  function syncFilterPills() {
    els.filterPills.querySelectorAll('.pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === state.activeFilter);
    });
  }

  // Global UI Event Listeners
  els.presetSelect.addEventListener('change', () => {
    const preset = PRESETS[els.presetSelect.value];
    if (preset) {
      loadConfigText(preset.config, false);
      showToast(`Lastet: ${preset.label}`);
    }
  });

  els.fileInput.addEventListener('change', () => {
    const file = els.fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let content = String(reader.result || '');
      if (els.chkAutoRedact.checked) {
        content = Parser.redactSecretsInConfig(content);
      }
      loadConfigText(content, false);
      showToast(`Leste inn ${file.name}${els.chkAutoRedact.checked ? ' (secrets sladdet)' : ''}`);
      els.fileInput.value = '';
    };
    reader.readAsText(file);
  });

  els.dialectSelect.addEventListener('change', () => {
    state.dialectOverride = els.dialectSelect.value;
    renderAll();
  });

  els.btnToggleInput.addEventListener('click', () => {
    const collapsed = els.workspace.classList.toggle('input-collapsed');
    els.btnToggleInput.textContent = collapsed ? '▶ Vis input' : '◀ Skjul input';
  });

  els.btnTheme.addEventListener('click', () => {
    const rootHtml = document.documentElement;
    const next = rootHtml.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    rootHtml.setAttribute('data-theme', next);
    els.btnTheme.textContent = next === 'light' ? '🌙 Mørk modus' : '☀️ Lys modus';
  });

  els.btnResetAll.addEventListener('click', () => {
    if (!state.model) return;
    loadConfigText(els.rawConfigInput.value, true);
    showToast('Alle endringer er nullstilt');
  });

  let inputDebounce = null;
  els.rawConfigInput.addEventListener('input', () => {
    clearTimeout(inputDebounce);
    inputDebounce = setTimeout(() => {
      loadConfigText(els.rawConfigInput.value, false);
    }, 150);
  });

  els.rawConfigInput.addEventListener('paste', () => {
    setTimeout(() => {
      if (els.chkAutoRedact.checked) {
        els.rawConfigInput.value = Parser.redactSecretsInConfig(els.rawConfigInput.value);
      }
      clearTimeout(inputDebounce);
      loadConfigText(els.rawConfigInput.value, false);
      showToast('Konfigurasjon analysert!');
    }, 20);
  });

  els.btnPasteClipboard.addEventListener('click', async () => {
    try {
      let text = await navigator.clipboard.readText();
      if (!text) {
        showToast('Utklippstavlen er tom');
        return;
      }
      if (els.chkAutoRedact.checked) {
        text = Parser.redactSecretsInConfig(text);
      }
      loadConfigText(text, false);
      showToast('Limt inn og analysert!');
    } catch (_err) {
      els.rawConfigInput.focus();
      showToast('Trykk Ctrl+V i tekstfeltet for å lime inn');
    }
  });

  els.btnRedact.addEventListener('click', () => {
    const redacted = Parser.redactSecretsInConfig(els.rawConfigInput.value);
    els.rawConfigInput.value = redacted;
    state.rawText = redacted;
    showToast('Passord, private nøkler og SNMP-strenger er sladdet');
  });

  els.btnClearInput.addEventListener('click', () => {
    loadConfigText('', false);
    els.rawConfigInput.focus();
  });

  els.btnMultiselectToggle.addEventListener('click', () => {
    state.multiSelectMode = !state.multiSelectMode;
    els.btnMultiselectToggle.classList.toggle('active-toggle', state.multiSelectMode);
    els.btnMultiselectToggle.textContent = state.multiSelectMode ? '☑ Flervalg: PÅ' : '☑ Flervalg: Av';
    showToast(state.multiSelectMode ? 'Flervalg aktivert: klikk på flere porter for interface range' : 'Flervalg avsluttet');
  });

  els.btnAddVlan.addEventListener('click', openAddVlanModal);
  els.btnAddLag.addEventListener('click', openAddLagModal);
  els.modalClose.addEventListener('click', closeModal);
  els.modalBackdrop.addEventListener('click', (ev) => {
    if (ev.target === els.modalBackdrop) closeModal();
  });

  els.portSearch.addEventListener('input', () => {
    state.searchQuery = els.portSearch.value.trim();
    renderPortBrowser();
  });

  els.filterPills.querySelectorAll('.pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeFilter = btn.dataset.filter;
      syncFilterPills();
      renderPortBrowser();
    });
  });

  els.outputTabs.querySelectorAll('.out-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.outputMode = tab.dataset.outmode;
      els.outputTabs.querySelectorAll('.out-tab').forEach(t => t.classList.toggle('active', t === tab));
      renderOutputPane();
    });
  });

  const bindOutputOpt = (el, key) => {
    el.addEventListener('change', () => {
      state.options[key] = el.checked;
      renderOutputPane();
    });
  };
  bindOutputOpt(els.optWrapper, 'includeWrapper');
  bindOutputOpt(els.optIncrementalTrunk, 'incrementalTrunk');
  bindOutputOpt(els.optInterfaceRange, 'useInterfaceRange');
  bindOutputOpt(els.optSaveConfig, 'includeSave');
  bindOutputOpt(els.optComments, 'includeComments');

  els.btnCopyCli.addEventListener('click', async () => {
    if (!state.lastGeneratedCliText) {
      showToast('Ingen CLI å kopiere ennå — gjør en endring først');
      return;
    }
    try {
      await navigator.clipboard.writeText(state.lastGeneratedCliText);
      showToast('✓ CLI kopiert! Klar til å paste rett i SSH / konsoll.');
    } catch (_err) {
      const ta = document.createElement('textarea');
      ta.value = state.lastGeneratedCliText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('✓ CLI kopiert til utklippstavle!');
    }
  });

  els.btnDownloadCli.addEventListener('click', () => {
    if (!state.lastGeneratedCliText) {
      showToast('Ingen CLI å laste ned ennå');
      return;
    }
    const blob = new Blob([state.lastGeneratedCliText + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const host = (state.model?.hostname || 'cisco-switch').replace(/[^a-z0-9_-]/gi, '_');
    a.href = url;
    a.download = `${host}-${state.outputMode}-config.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Boot with default SG300 show-tech demo preset
  loadConfigText(PRESETS.sg300ShowTech.config, false);
})();
