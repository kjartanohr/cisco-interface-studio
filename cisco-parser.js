// Cisco Switch Configuration Parser, Diff Engine, Audit Analyzer & CLI Generator
// Supports Cisco IOS / IOS-XE (Catalyst) and Cisco SMB (SG300 / SG350 / CBS).
(function (root) {
  'use strict';

/**
 * Expand a Cisco VLAN list string (e.g. "50-51,60,102-105") into a sorted unique integer array.
 */
function parseVlanRangeString(str) {
  if (!str) return [];
  const cleaned = String(str).trim().toLowerCase();
  if (!cleaned || cleaned === 'none' || cleaned === 'all') return [];
  const set = new Set();
  const parts = cleaned.split(/[,\s]+/).filter(Boolean);
  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start >= 1 && end <= 4094 && start <= end) {
        for (let v = start; v <= end; v++) set.add(v);
      }
    } else if (/^\d+$/.test(part)) {
      const v = Number(part);
      if (v >= 1 && v <= 4094) set.add(v);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Compress an array/Set of VLAN integers into canonical Cisco range string ("50-51,60,102-105").
 */
function formatVlanRangeString(vlans) {
  const sorted = Array.from(new Set(vlans.map(Number).filter(v => v >= 1 && v <= 4094))).sort((a, b) => a - b);
  if (sorted.length === 0) return '';
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(',');
}

/**
 * Split a list of VLAN numbers into wrapped CLI chunks without breaking range tokens.
 */
function wrapVlanCommandLines(vlans, prefix, maxLineLength = 76) {
  const full = formatVlanRangeString(vlans);
  if (!full) return [];
  const tokens = full.split(',');
  const lines = [];
  let currentTokens = [];
  for (const token of tokens) {
    const candidate = currentTokens.length === 0
      ? `${prefix} ${token}`
      : `${prefix} ${currentTokens.join(',')},${token}`;
    if (candidate.length > maxLineLength && currentTokens.length > 0) {
      lines.push(`${prefix} ${currentTokens.join(',')}`);
      currentTokens = [token];
    } else {
      currentTokens.push(token);
    }
  }
  if (currentTokens.length > 0) {
    lines.push(`${prefix} ${currentTokens.join(',')}`);
  }
  return lines;
}

/**
 * Detect Cisco CLI dialect ('smb' for SG300/SG350/CBS vs 'ios' for Catalyst IOS/IOS-XE).
 */
function detectDialect(rawText) {
  const text = String(rawText || '');
  const smbSignals = [
    /^config-file-header\b/m,
    /^ssd-control-start\b/m,
    /^set system mode\b/m,
    /^vlan database\b/m,
    /^interface gigabitethernet\d+\s*$/m,
    /^\s*switchport protected-port\b/m,
    /^\s*spanning-tree disable\b/m
  ];
  const iosSignals = [
    /^version \d+\.\d+/m,
    /^Current configuration\s*:/m,
    /^service timestamps\b/m,
    /^interface (?:GigabitEthernet|TenGigabitEthernet|FastEthernet|TwentyFiveGigE|FortyGigabitEthernet|HundredGigE|TwoGigabitEthernet|FiveGigabitEthernet)\d+\/\d+/m,
    /^\s*switchport trunk encapsulation\b/m,
    /^\s*ip dhcp snooping\b/m
  ];

  let smbScore = 0;
  let iosScore = 0;
  for (const re of smbSignals) if (re.test(text)) smbScore += 2;
  for (const re of iosSignals) if (re.test(text)) iosScore += 2;

  if (smbScore > iosScore) return 'smb';
  if (iosScore > smbScore) return 'ios';
  return 'ios';
}

/**
 * Redact passwords, secrets, private keys, SNMP communities, and SSH session details from raw config / show tech text.
 */
function redactSecretsInConfig(rawText) {
  if (!rawText) return '';
  return String(rawText)
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, '-----BEGIN PRIVATE KEY-----\n<REDACTED_PRIVATE_KEY>\n-----END PRIVATE KEY-----')
    .replace(/^(\s*username\s+\S+.*?\b(?:password|secret)\s+(?:encrypted\s+|\d+\s+)?)\S+/gim, '$1<REDACTED>')
    .replace(/^(\s*enable\s+(?:password|secret)(?:\s+\d+)?\s+)\S+/gim, '$1<REDACTED>')
    .replace(/^(\s*snmp-server\s+community\s+)\S+/gim, '$1<REDACTED>')
    .replace(/^(\s*snmp-server\s+host\s+\S+(?:\s+traps)?(?:\s+version\s+\S+)?\s+)\S+/gim, '$1<REDACTED>')
    .replace(/^(\s*(?:tacacs-server|radius-server|key)\s+key(?:\s+\d+)?\s+)\S+/gim, '$1<REDACTED>')
    .replace(/^(\s*password\s+(?:\d+\s+|encrypted\s+)?)\S+/gim, '$1<REDACTED>')
    .replace(/^(\s*(?:snmp-server\s+contact|System Contact:)\s+).*$/gim, '$1netops@example.invalid')
    .replace(/(\bssh\s+\S+@)\S+/gi, '$1<SWITCH_IP>');
}

/**
 * Normalize short/long Cisco interface names to a canonical lookup key (e.g. "gi1" & "gigabitethernet1" -> "gi:1",
 * "Gi1/0/1" & "GigabitEthernet1/0/1" -> "gi:1/0/1", "Po5" & "Port-channel5" -> "po:5").
 */
function canonicalPortKey(name) {
  const s = String(name || '').trim().toLowerCase();
  let m = s.match(/^(?:gigabitethernet|gi)\s*([\d/]+)$/);
  if (m) return `gi:${m[1]}`;
  m = s.match(/^(?:tengigabitethernet|te|tengige)\s*([\d/]+)$/);
  if (m) return `te:${m[1]}`;
  m = s.match(/^(?:twentyfivegige|tw)\s*([\d/]+)$/);
  if (m) return `tw:${m[1]}`;
  m = s.match(/^(?:fortygigabitethernet|fo)\s*([\d/]+)$/);
  if (m) return `fo:${m[1]}`;
  m = s.match(/^(?:hundredgige|hu)\s*([\d/]+)$/);
  if (m) return `hu:${m[1]}`;
  m = s.match(/^(?:fastethernet|fa)\s*([\d/]+)$/);
  if (m) return `fa:${m[1]}`;
  m = s.match(/^(?:port-channel|po)\s*(\d+)$/);
  if (m) return `po:${m[1]}`;
  m = s.match(/^vlan\s*(\d+)$/);
  if (m) return `vlan:${m[1]}`;
  return s;
}

/**
 * Format byte count into human-readable KB / MB / GB / TB.
 */
function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let idx = 0;
  let val = num;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

/**
 * Split a "show tech" / "show tech-support" capture into named sections and extract operational telemetry.
 */
function extractShowTechData(rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const sections = new Map();
  let currentSection = null;
  let buf = [];

  const headerRe = /^-{10,}\s*([^-].*?)\s*-{10,}\s*$/;
  for (const line of lines) {
    const m = line.match(headerRe);
    if (m) {
      const title = m[1].trim().toLowerCase().replace(/\s+/g, ' ');
      // Ignore pure dashed table separator lines (which contain only dashes/spaces)
      if (/[a-z]/i.test(title)) {
        if (currentSection) {
          sections.set(currentSection, buf.join('\n'));
        }
        currentSection = title;
        buf = [];
        continue;
      }
    }
    if (currentSection) {
      buf.push(line);
    }
  }
  if (currentSection) {
    sections.set(currentSection, buf.join('\n'));
  }

  const hasShowTech = sections.has('show running-config') || sections.has('show interfaces status') || sections.has('show version');
  const runningConfigText = sections.get('show running-config') || text;

  const systemInfo = {
    hasShowTech,
    description: '',
    uptime: '',
    swVersion: '',
    hwVersion: '',
    systemMode: '',
    cpuSummary: '',
    stpMode: '',
    stpIsRoot: false
  };

  const portTelemetry = new Map(); // canonicalPortKey -> telemetry object
  const getTelemetry = (portName) => {
    const key = canonicalPortKey(portName);
    if (!portTelemetry.has(key)) {
      portTelemetry.set(key, {
        mediaType: '',
        linkState: '', // 'up' | 'down' | 'not-present' | 'err-disabled'
        operSpeed: '',
        operDuplex: '',
        lagSummary: '',
        errDisableReason: '',
        stpState: '',
        stpRole: '',
        rxBytes: 0,
        txBytes: 0,
        neighbors: []
      });
    }
    return portTelemetry.get(key);
  };

  // 1. show system & show version & show system mode & show cpu utilization
  const sysSec = sections.get('show system') || '';
  if (sysSec) {
    const descM = sysSec.match(/^System Description:\s*(.+)$/mi);
    if (descM) systemInfo.description = descM[1].trim();
    const upM = sysSec.match(/^System Up Time(?:\s*\([^)]*\))?\s*:\s*(.+)$/mi);
    if (upM) {
      const rawUp = upM[1].trim();
      const dhm = rawUp.match(/^(\d+),(\d+):(\d+):(\d+)$/);
      systemInfo.uptime = dhm ? `${dhm[1]}d ${Number(dhm[2])}t ${Number(dhm[3])}m` : rawUp;
    }
  }

  const verSec = sections.get('show version') || '';
  if (verSec) {
    const swM = verSec.match(/^SW version\s+(\S+)/mi) || verSec.match(/Cisco IOS XE Software,\s*Version\s+(\S+)/mi) || verSec.match(/Version\s+([\d.()A-Za-z]+)/i);
    if (swM) systemInfo.swVersion = swM[1].replace(/,$/, '');
    const hwM = verSec.match(/^HW version\s+(\S+)/mi) || verSec.match(/^Model [Nn]umber\s*:\s*(\S+)/mi);
    if (hwM) systemInfo.hwVersion = hwM[1];
    if (!systemInfo.description) {
      const modelM = verSec.match(/^(cisco\s+\S+(?:\s+\S+)?)\s+.*processor/mi);
      if (modelM) systemInfo.description = modelM[1];
    }
  }

  const modeSec = sections.get('show system mode') || '';
  if (modeSec) {
    const m = modeSec.match(/^Mode:\s*(\S+)/mi);
    if (m) systemInfo.systemMode = m[1];
  }

  const cpuSec = sections.get('show cpu utilization') || sections.get('show processes cpu') || '';
  if (cpuSec) {
    const m = cpuSec.match(/five seconds:\s*(\d+%?);\s*one minute:\s*(\d+%?);\s*five minutes:\s*(\d+%?)/i);
    if (m) systemInfo.cpuSummary = `5s: ${m[1]} · 1m: ${m[2]} · 5m: ${m[3]}`;
  }

  // 2. show interfaces status (SG300 & Catalyst IOS formats)
  const statusSec = sections.get('show interfaces status') || '';
  if (statusSec) {
    for (const raw of statusSec.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('Port') || line.startsWith('Ch ') || line.startsWith('---')) continue;

      // SG300 physical: gi1  1G-Copper  Full  100  Enabled  Off  Up  Disabled  On
      const sgPhys = line.match(/^((?:gi|fa|te|eth)\d+(?:\/\d+)*)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(Up|Down|Not Present)\b/i);
      if (sgPhys) {
        const t = getTelemetry(sgPhys[1]);
        t.mediaType = sgPhys[2] !== '--' ? sgPhys[2] : t.mediaType;
        t.operDuplex = sgPhys[3] !== '--' ? sgPhys[3] : '';
        t.operSpeed = sgPhys[4] !== '--' ? sgPhys[4] : '';
        t.linkState = sgPhys[7].toLowerCase().replace(/\s+/g, '-');
        continue;
      }

      // SG300 Port-channel: Po5  1G  Full  1000  Enabled  Off  Up
      const sgPo = line.match(/^(Po\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(Up|Down|Not Present)\b/i);
      if (sgPo) {
        const t = getTelemetry(sgPo[1]);
        if (sgPo[2] !== '--') t.mediaType = sgPo[2];
        t.operDuplex = sgPo[3] !== '--' ? sgPo[3] : '';
        t.operSpeed = sgPo[4] !== '--' ? sgPo[4] : '';
        t.linkState = sgPo[7].toLowerCase().replace(/\s+/g, '-');
        continue;
      }

      // Catalyst IOS format: Gi1/0/1   Kontor   connected   10   a-full  a-1000 10/100/1000BaseTX
      const iosM = line.match(/^((?:Gi|Te|Tw|Fo|Hu|Fa|Po)\S+)\s+.*?\b(connected|notconnect|disabled|err-disabled|monitoring)\s+\S+\s+(\S+)\s+(\S+)\s*(.*)$/i);
      if (iosM) {
        const t = getTelemetry(iosM[1]);
        const st = iosM[2].toLowerCase();
        t.linkState = st === 'connected' ? 'up' : st === 'err-disabled' ? 'err-disabled' : 'down';
        const dup = iosM[3].replace(/^a-/i, '');
        const spd = iosM[4].replace(/^a-/i, '');
        t.operDuplex = dup !== 'auto' ? dup : '';
        t.operSpeed = spd !== 'auto' ? spd : '';
        if (iosM[5]) t.mediaType = iosM[5].trim();
      }
    }
  }

  // 3. show interfaces port-channel (SG300)
  const poSec = sections.get('show interfaces port-channel') || '';
  if (poSec) {
    for (const raw of poSec.split('\n')) {
      const m = raw.trim().match(/^(Po\d+)\s+(.+)$/i);
      if (m && !/^Ports$/i.test(m[2])) {
        const t = getTelemetry(m[1]);
        t.lagSummary = m[2].trim();
      }
    }
  }

  // 4. spanning tree info (SG300 / RSTP)
  const stpSec = sections.get('spanning tree info') || '';
  if (stpSec) {
    const modeM = stpSec.match(/Spanning tree enabled mode\s+(\S+)/i);
    if (modeM) systemInfo.stpMode = modeM[1];
    if (/This switch is the root/i.test(stpSec)) systemInfo.stpIsRoot = true;
    for (const raw of stpSec.split('\n')) {
      const m = raw.trim().match(/^((?:gi|fa|te|Po)\d+(?:\/\d+)*)\s+(enabled|disabled)\s+\S+\s+\d+\s+(Frw|Blk|Dsbl|Lrn|Lst)\s+(\S+)/i);
      if (m) {
        const t = getTelemetry(m[1]);
        t.stpState = m[3];
        t.stpRole = m[4] !== '-' ? m[4] : '';
      }
    }
  }

  // 5. show lldp neighbors
  const lldpSec = sections.get('show lldp neighbors') || '';
  if (lldpSec) {
    for (const raw of lldpSec.split('\n')) {
      const line = raw.trim();
      // SG300: gi4   00:00:5e:00:53:11   Port 1   ACC-SW-ETG1   B   108
      const sgLldp = line.match(/^((?:gi|fa|te|Gi|Te|Tw|Fa)\d+(?:\/\d+)*)\s+([0-9a-f:.]{11,20})\s+(.+?)\s{2,}(\S+)\s+([A-Za-z,]+)\s+\d+$/i);
      if (sgLldp) {
        const t = getTelemetry(sgLldp[1]);
        t.neighbors.push({
          proto: 'LLDP',
          deviceId: sgLldp[2].trim(),
          remotePort: sgLldp[3].trim(),
          systemName: sgLldp[4].trim(),
          capabilities: sgLldp[5].trim()
        });
        continue;
      }
      // IOS LLDP: Device ID   Local Intf   Hold-time   Capability   Port ID
      const iosLldp = line.match(/^(\S+)\s+((?:Gi|Te|Tw|Fo|Hu|Fa)\d+\/\S+)\s+\d+\s+([A-Za-z,\s]+?)\s+(\S+)$/i);
      if (iosLldp && !/^Device/i.test(iosLldp[1])) {
        const t = getTelemetry(iosLldp[2]);
        t.neighbors.push({
          proto: 'LLDP',
          deviceId: iosLldp[1],
          remotePort: iosLldp[4],
          systemName: iosLldp[1],
          capabilities: iosLldp[3].trim()
        });
      }
    }
  }

  // 6. show cdp neighbors
  const cdpSec = sections.get('show cdp neighbors') || '';
  if (cdpSec) {
    for (const raw of cdpSec.split('\n')) {
      const line = raw.trim();
      const m = line.match(/^(\S+)\s+((?:gi|fa|te|Gi|Te|Tw|Fo|Fa)\s*[\d/]+)\s+\d+\s+([RTHSImpB\s]+?)\s+(\S+)\s+(.+)$/i);
      if (m && !/^Device/i.test(m[1])) {
        const t = getTelemetry(m[2]);
        t.neighbors.push({
          proto: 'CDP',
          deviceId: m[1],
          remotePort: m[5].trim(),
          systemName: m[1],
          capabilities: m[3].trim(),
          platform: m[4].trim()
        });
      }
    }
  }

  // 7. show errdisable interfaces
  const errSec = sections.get('show errdisable interfaces') || '';
  if (errSec) {
    for (const raw of errSec.split('\n')) {
      const m = raw.trim().match(/^((?:gi|fa|te|Po|Gi|Te)\S+)\s+(.+)$/i);
      if (m && !/^Interface/i.test(m[1]) && !/^-+/.test(m[1])) {
        const t = getTelemetry(m[1]);
        t.linkState = 'err-disabled';
        t.errDisableReason = m[2].trim();
      }
    }
  }

  // 8. show interfaces counters (SG300 with wrapped 13+ digit octet counters)
  const cntSec = sections.get('show interfaces counters') || '';
  if (cntSec) {
    let mode = ''; // 'in' | 'out'
    let lastPortKey = null;
    for (const raw of cntSec.split('\n')) {
      const line = raw.trim();
      if (/InOctets$/i.test(line)) {
        mode = 'in';
        lastPortKey = null;
        continue;
      }
      if (/OutOctets$/i.test(line)) {
        mode = 'out';
        lastPortKey = null;
        continue;
      }
      const rowM = line.match(/^((?:gi|fa|te|Po)\d+(?:\/\d+)*)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/i);
      if (rowM && mode) {
        const t = getTelemetry(rowM[1]);
        lastPortKey = canonicalPortKey(rowM[1]);
        if (mode === 'in') t.rxBytesStr = rowM[5];
        else t.txBytesStr = rowM[5];
        continue;
      }
      // Wrapped trailing digits of large 64-bit octet counter on SG300
      if (/^\d+$/.test(line) && lastPortKey && portTelemetry.has(lastPortKey)) {
        const t = portTelemetry.get(lastPortKey);
        if (mode === 'in' && t.rxBytesStr) t.rxBytesStr += line;
        else if (mode === 'out' && t.txBytesStr) t.txBytesStr += line;
        continue;
      }
      lastPortKey = null;
    }
    for (const t of portTelemetry.values()) {
      if (t.rxBytesStr) {
        t.rxBytes = Number(t.rxBytesStr) || 0;
        delete t.rxBytesStr;
      }
      if (t.txBytesStr) {
        t.txBytes = Number(t.txBytesStr) || 0;
        delete t.txBytesStr;
      }
    }
  }

  return {
    hasShowTech,
    runningConfigText,
    systemInfo,
    portTelemetry
  };
}

/**
 * Create a clean default port configuration object.
 */
function createDefaultPortConfig(kind = 'physical') {
  return {
    shutdown: false,
    description: '',
    vlanName: '', // SG300 interface vlan name
    mode: kind === 'svi' ? 'routed' : 'default', // 'default' | 'access' | 'trunk' | 'general' | 'dynamic-auto' | 'dynamic-desirable' | 'routed'
    hadExplicitModeLine: false,
    trunkEncap: '', // '' | 'dot1q' | 'isl' | 'negotiate'
    nonegotiate: false,
    accessVlan: 1,
    voiceVlan: '',
    nativeVlan: 1,
    trunkAllowedAll: true,
    trunkVlans: [],
    ipAddress: '', // "192.0.2.10 255.255.255.0"
    ipDhcp: 'default', // 'default' | 'enabled' | 'disabled'
    helperAddresses: [],
    ipRedirects: 'default', // 'default' | 'disabled'
    ipProxyArp: 'default', // 'default' | 'disabled'
    vrf: '',
    speed: '',
    duplex: '',
    flowcontrol: '',
    poe: '', // '' | 'auto' | 'never' | 'static'
    mtu: '',
    lldpTx: true,
    lldpRx: true,
    cdpEnable: true,
    stpEnabled: true,
    portfast: '', // '' | 'edge' | 'trunk' | 'disable'
    bpduguard: '', // '' | 'enable' | 'disable'
    bpdufilter: '', // '' | 'enable' | 'disable'
    stpGuard: '', // '' | 'root' | 'loop' | 'none'
    stpCost: '',
    stpPriority: '',
    channelGroup: '',
    channelMode: '',
    protectedPort: false,
    portSecurity: false,
    portSecurityMax: '',
    portSecurityViolation: '',
    portSecuritySticky: false,
    dhcpSnoopingTrust: false,
    dhcpSnoopingRate: '',
    arpInspectionTrust: false,
    ipSourceGuard: false,
    stormBroadcast: '',
    stormMulticast: '',
    dot1x: 'off', // 'off' | 'dot1x-mab' | 'dot1x-only' | 'mab-only'
    dot1xHostMode: '', // '' | 'single-host' | 'multi-auth' | 'multi-domain' | 'multi-host'
    customLines: []
  };
}

function clonePortConfig(cfg) {
  return {
    ...cfg,
    trunkVlans: [...cfg.trunkVlans],
    helperAddresses: [...cfg.helperAddresses],
    customLines: [...cfg.customLines]
  };
}

function unquoteCiscoString(val) {
  const trimmed = String(val || '').trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function classifyInterfaceName(rawName) {
  const name = rawName.trim();
  const lower = name.toLowerCase();

  if (/^vlan\s*\d+$/i.test(name)) {
    const num = Number(name.match(/\d+/)[0]);
    return {
      kind: 'svi',
      shortLabel: `Vl${num}`,
      sortGroup: 3,
      sortNumbers: [num],
      portIndex: num,
      isSfpGuess: false
    };
  }

  if (/^(?:port-channel|po)\s*\d+$/i.test(name)) {
    const num = Number(name.match(/\d+/)[0]);
    return {
      kind: 'port-channel',
      shortLabel: `Po${num}`,
      sortGroup: 2,
      sortNumbers: [num],
      portIndex: num,
      isSfpGuess: false
    };
  }

  const physMatch = lower.match(
    /^(gigabitethernet|tengigabitethernet|twentyfivegige|fortygigabitethernet|hundredgige|twogigabitethernet|fivegigabitethernet|fastethernet|ethernet|gi|te|tw|fo|hu|fa|eth)\s*([\d/]+)$/i
  );
  if (physMatch) {
    const prefixRaw = physMatch[1].toLowerCase();
    const nums = physMatch[2].split('/').map(Number);
    let shortPrefix = 'Gi';
    let highSpeed = false;
    if (prefixRaw.startsWith('ten') || prefixRaw === 'te') {
      shortPrefix = 'Te';
      highSpeed = true;
    } else if (prefixRaw.startsWith('twenty') || prefixRaw === 'tw') {
      shortPrefix = 'Tw';
      highSpeed = true;
    } else if (prefixRaw.startsWith('forty') || prefixRaw === 'fo') {
      shortPrefix = 'Fo';
      highSpeed = true;
    } else if (prefixRaw.startsWith('hundred') || prefixRaw === 'hu') {
      shortPrefix = 'Hu';
      highSpeed = true;
    } else if (prefixRaw.startsWith('fast') || prefixRaw === 'fa') {
      shortPrefix = 'Fa';
    } else if (prefixRaw.startsWith('two')) {
      shortPrefix = '2Gi';
    } else if (prefixRaw.startsWith('five')) {
      shortPrefix = '5Gi';
    } else if (prefixRaw.startsWith('eth')) {
      shortPrefix = 'Eth';
    }

    // Uplinks on modular switches (e.g. Gi1/1/1 vs Gi1/0/1, or Te1/1/1)
    const isUplinkModule = nums.length >= 3 && nums[1] >= 1;
    return {
      kind: 'physical',
      shortLabel: `${shortPrefix}${physMatch[2]}`,
      sortGroup: 1,
      sortNumbers: [highSpeed ? 2 : 1, ...nums],
      portIndex: nums[nums.length - 1],
      moduleIndex: nums.length >= 3 ? nums[1] : 0,
      isSfpGuess: highSpeed || isUplinkModule
    };
  }

  const fallbackNums = (name.match(/\d+/g) || [0]).map(Number);
  return {
    kind: 'other',
    shortLabel: name.slice(0, 10),
    sortGroup: 4,
    sortNumbers: fallbackNums,
    portIndex: fallbackNums[fallbackNums.length - 1] || 0,
    isSfpGuess: false
  };
}

function compareInterfaces(a, b) {
  if (a.meta.sortGroup !== b.meta.sortGroup) return a.meta.sortGroup - b.meta.sortGroup;
  const len = Math.max(a.meta.sortNumbers.length, b.meta.sortNumbers.length);
  for (let i = 0; i < len; i++) {
    const av = a.meta.sortNumbers[i] ?? -1;
    const bv = b.meta.sortNumbers[i] ?? -1;
    if (av !== bv) return av - bv;
  }
  return a.name.localeCompare(b.name);
}

/**
 * Parse a single interface's inner CLI lines into a structured PortConfig.
 */
function parseInterfaceBody(lines, kind) {
  const cfg = createDefaultPortConfig(kind);
  let hasDot1x = false;
  let hasMab = false;
  let hasTrunkSubcommand = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === '!' || line === 'exit') continue;

    if (line === 'shutdown') {
      cfg.shutdown = true;
    } else if (line === 'no shutdown') {
      cfg.shutdown = false;
    } else if (/^description\s+(.+)$/i.test(line)) {
      const m = line.match(/^description\s+(.+)$/i);
      cfg.description = unquoteCiscoString(m[1]);
    } else if (kind === 'svi' && /^name\s+(.+)$/i.test(line)) {
      const m = line.match(/^name\s+(.+)$/i);
      cfg.vlanName = unquoteCiscoString(m[1]);
    } else if (/^no switchport$/i.test(line)) {
      cfg.mode = 'routed';
      cfg.hadExplicitModeLine = true;
    } else if (/^switchport$/i.test(line)) {
      // Explicit L2 switchport on platforms where L3 is default; keep mode resolution to subsequent lines
    } else if (/^switchport mode\s+(.+)$/i.test(line)) {
      const modeStr = line.match(/^switchport mode\s+(.+)$/i)[1].trim().toLowerCase();
      cfg.hadExplicitModeLine = true;
      if (modeStr === 'access') cfg.mode = 'access';
      else if (modeStr === 'trunk') cfg.mode = 'trunk';
      else if (modeStr === 'general') cfg.mode = 'general';
      else if (modeStr === 'dynamic auto') cfg.mode = 'dynamic-auto';
      else if (modeStr === 'dynamic desirable') cfg.mode = 'dynamic-desirable';
      else cfg.customLines.push(line);
    } else if (/^switchport trunk encapsulation\s+(\S+)$/i.test(line)) {
      cfg.trunkEncap = line.match(/^switchport trunk encapsulation\s+(\S+)$/i)[1].toLowerCase();
      hasTrunkSubcommand = true;
    } else if (/^switchport nonegotiate$/i.test(line)) {
      cfg.nonegotiate = true;
    } else if (/^switchport access vlan\s+(\d+)$/i.test(line)) {
      cfg.accessVlan = Number(line.match(/^switchport access vlan\s+(\d+)$/i)[1]);
    } else if (/^switchport voice vlan\s+(\S+)$/i.test(line)) {
      cfg.voiceVlan = line.match(/^switchport voice vlan\s+(\S+)$/i)[1];
    } else if (/^voice vlan enable$/i.test(line)) {
      if (!cfg.voiceVlan) cfg.voiceVlan = 'enable';
    } else if (/^switchport trunk native vlan\s+(\d+)$/i.test(line)) {
      cfg.nativeVlan = Number(line.match(/^switchport trunk native vlan\s+(\d+)$/i)[1]);
      hasTrunkSubcommand = true;
    } else if (/^switchport (?:trunk|general) allowed vlan\s+(.+)$/i.test(line)) {
      hasTrunkSubcommand = true;
      const rest = line.match(/^switchport (?:trunk|general) allowed vlan\s+(.+)$/i)[1].trim();
      if (/^all$/i.test(rest)) {
        cfg.trunkAllowedAll = true;
        cfg.trunkVlans = [];
      } else if (/^none$/i.test(rest)) {
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = [];
      } else if (/^add\s+(.+)$/i.test(rest)) {
        const added = parseVlanRangeString(rest.replace(/^add\s+/i, ''));
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = Array.from(new Set([...cfg.trunkVlans, ...added])).sort((a, b) => a - b);
      } else if (/^remove\s+(.+)$/i.test(rest)) {
        const removed = new Set(parseVlanRangeString(rest.replace(/^remove\s+/i, '')));
        const base = cfg.trunkAllowedAll
          ? Array.from({ length: 4094 }, (_, idx) => idx + 1)
          : cfg.trunkVlans;
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = base.filter(v => !removed.has(v));
      } else if (/^except\s+(.+)$/i.test(rest)) {
        const excluded = new Set(parseVlanRangeString(rest.replace(/^except\s+/i, '')));
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = Array.from({ length: 4094 }, (_, idx) => idx + 1).filter(v => !excluded.has(v));
      } else {
        // Explicit list replacement (e.g. "switchport trunk allowed vlan 10,20,30")
        cfg.trunkAllowedAll = false;
        cfg.trunkVlans = parseVlanRangeString(rest);
      }
    } else if (/^ip address dhcp$/i.test(line)) {
      cfg.ipDhcp = 'enabled';
      cfg.ipAddress = '';
    } else if (/^no ip address dhcp$/i.test(line)) {
      cfg.ipDhcp = 'disabled';
    } else if (/^no ip address$/i.test(line)) {
      cfg.ipAddress = '';
    } else if (/^ip address\s+(\d+\.\d+\.\d+\.\d+\s+\d+\.\d+\.\d+\.\d+|\d+\.\d+\.\d+\.\d+\/\d+)$/i.test(line)) {
      cfg.ipAddress = line.replace(/^ip address\s+/i, '').trim();
      if (kind !== 'svi') cfg.mode = 'routed';
    } else if (/^ip helper-address\s+(\S+)$/i.test(line)) {
      const helper = line.match(/^ip helper-address\s+(\S+)$/i)[1];
      if (!cfg.helperAddresses.includes(helper)) cfg.helperAddresses.push(helper);
    } else if (/^no ip redirects$/i.test(line)) {
      cfg.ipRedirects = 'disabled';
    } else if (/^no ip proxy-arp$/i.test(line)) {
      cfg.ipProxyArp = 'disabled';
    } else if (/^(?:ip\s+)?vrf forwarding\s+(\S+)$/i.test(line)) {
      cfg.vrf = line.match(/^(?:ip\s+)?vrf forwarding\s+(\S+)$/i)[1];
    } else if (/^speed\s+(.+)$/i.test(line)) {
      cfg.speed = line.match(/^speed\s+(.+)$/i)[1].trim().toLowerCase();
    } else if (/^duplex\s+(.+)$/i.test(line)) {
      cfg.duplex = line.match(/^duplex\s+(.+)$/i)[1].trim().toLowerCase();
    } else if (/^flowcontrol\s+(.+)$/i.test(line)) {
      cfg.flowcontrol = line.match(/^flowcontrol\s+(.+)$/i)[1].trim().toLowerCase();
    } else if (/^power inline\s+(\S+)/i.test(line)) {
      cfg.poe = line.match(/^power inline\s+(\S+)/i)[1].toLowerCase();
    } else if (/^mtu\s+(\d+)$/i.test(line)) {
      cfg.mtu = line.match(/^mtu\s+(\d+)$/i)[1];
    } else if (/^no lldp transmit$/i.test(line)) {
      cfg.lldpTx = false;
    } else if (/^lldp transmit$/i.test(line)) {
      cfg.lldpTx = true;
    } else if (/^no lldp receive$/i.test(line)) {
      cfg.lldpRx = false;
    } else if (/^lldp receive$/i.test(line)) {
      cfg.lldpRx = true;
    } else if (/^no cdp enable$/i.test(line)) {
      cfg.cdpEnable = false;
    } else if (/^cdp enable$/i.test(line)) {
      cfg.cdpEnable = true;
    } else if (/^spanning-tree disable$/i.test(line)) {
      cfg.stpEnabled = false;
    } else if (/^no spanning-tree disable$/i.test(line)) {
      cfg.stpEnabled = true;
    } else if (/^spanning-tree portfast(?:\s+(edge|trunk|disable))?$/i.test(line)) {
      const sub = (line.match(/^spanning-tree portfast(?:\s+(edge|trunk|disable))?$/i)[1] || 'edge').toLowerCase();
      cfg.portfast = sub === 'trunk' ? 'trunk' : sub === 'disable' ? 'disable' : 'edge';
    } else if (/^spanning-tree bpduguard\s+(enable|disable)$/i.test(line)) {
      cfg.bpduguard = line.match(/^spanning-tree bpduguard\s+(enable|disable)$/i)[1].toLowerCase();
    } else if (/^spanning-tree bpdufilter\s+(enable|disable)$/i.test(line)) {
      cfg.bpdufilter = line.match(/^spanning-tree bpdufilter\s+(enable|disable)$/i)[1].toLowerCase();
    } else if (/^spanning-tree guard\s+(root|loop|none)$/i.test(line)) {
      cfg.stpGuard = line.match(/^spanning-tree guard\s+(root|loop|none)$/i)[1].toLowerCase();
    } else if (/^spanning-tree cost\s+(\d+)$/i.test(line)) {
      cfg.stpCost = line.match(/^spanning-tree cost\s+(\d+)$/i)[1];
    } else if (/^spanning-tree port-priority\s+(\d+)$/i.test(line)) {
      cfg.stpPriority = line.match(/^spanning-tree port-priority\s+(\d+)$/i)[1];
    } else if (/^channel-group\s+(\d+)(?:\s+mode\s+(\S+))?$/i.test(line)) {
      const m = line.match(/^channel-group\s+(\d+)(?:\s+mode\s+(\S+))?$/i);
      cfg.channelGroup = m[1];
      cfg.channelMode = (m[2] || 'on').toLowerCase();
    } else if (/^switchport protected(?:-port)?$/i.test(line)) {
      cfg.protectedPort = true;
    } else if (/^switchport port-security$/i.test(line)) {
      cfg.portSecurity = true;
    } else if (/^switchport port-security maximum\s+(\d+)$/i.test(line)) {
      cfg.portSecurity = true;
      cfg.portSecurityMax = line.match(/^switchport port-security maximum\s+(\d+)$/i)[1];
    } else if (/^switchport port-security violation\s+(protect|restrict|shutdown)$/i.test(line)) {
      cfg.portSecurity = true;
      cfg.portSecurityViolation = line.match(/^switchport port-security violation\s+(protect|restrict|shutdown)$/i)[1].toLowerCase();
    } else if (/^switchport port-security mac-address sticky$/i.test(line)) {
      cfg.portSecurity = true;
      cfg.portSecuritySticky = true;
    } else if (/^ip dhcp snooping trust$/i.test(line)) {
      cfg.dhcpSnoopingTrust = true;
    } else if (/^ip dhcp snooping limit rate\s+(\d+)$/i.test(line)) {
      cfg.dhcpSnoopingRate = line.match(/^ip dhcp snooping limit rate\s+(\d+)$/i)[1];
    } else if (/^ip arp inspection trust$/i.test(line)) {
      cfg.arpInspectionTrust = true;
    } else if (/^ip verify source\b/i.test(line)) {
      cfg.ipSourceGuard = true;
    } else if (/^storm-control broadcast level\s+(\S+)/i.test(line)) {
      cfg.stormBroadcast = line.match(/^storm-control broadcast level\s+(\S+)/i)[1];
    } else if (/^storm-control multicast level\s+(\S+)/i.test(line)) {
      cfg.stormMulticast = line.match(/^storm-control multicast level\s+(\S+)/i)[1];
    } else if (/^dot1x pae authenticator$/i.test(line)) {
      hasDot1x = true;
    } else if (/^mab$/i.test(line)) {
      hasMab = true;
    } else if (/^authentication port-control auto$/i.test(line)) {
      // Paired with dot1x / mab
    } else if (/^authentication host-mode\s+(\S+)$/i.test(line)) {
      cfg.dot1xHostMode = line.match(/^authentication host-mode\s+(\S+)$/i)[1].toLowerCase();
    } else {
      cfg.customLines.push(line);
    }
  }

  if (hasDot1x && hasMab) cfg.dot1x = 'dot1x-mab';
  else if (hasDot1x) cfg.dot1x = 'dot1x-only';
  else if (hasMab) cfg.dot1x = 'mab-only';

  // On SG300 / SMB switches, ports with trunk allowed/native VLAN config omit "switchport mode trunk"
  if (cfg.mode === 'default' && hasTrunkSubcommand) {
    cfg.mode = 'trunk';
  }

  return cfg;
}

/**
 * Parse a complete or partial Cisco running-config OR "show tech" capture into a reactive SwitchModel.
 */
function parseCiscoConfig(rawText) {
  const showTech = extractShowTechData(rawText);
  const text = String(showTech.runningConfigText || '').replace(/\r\n/g, '\n');
  const detectedDialect = detectDialect(text);
  const lines = text.split('\n');

  let hostname = 'cisco-switch';
  const vlans = new Map(); // id -> { id, name, fromConfig: true }
  vlans.set(1, { id: 1, name: 'default', fromConfig: true });

  const ensureVlan = (id, name = '') => {
    const num = Number(id);
    if (!num || num < 1 || num > 4094) return;
    const existing = vlans.get(num);
    if (!existing) {
      vlans.set(num, { id: num, name: name || `VLAN${String(num).padStart(4, '0')}`, fromConfig: true });
    } else if (name && (existing.name === `VLAN${String(num).padStart(4, '0')}` || existing.name === 'default' || !existing.name)) {
      existing.name = name;
    }
  };

  const rawInterfaces = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Skip multi-line PEM certificates / private keys inside running-config
    if (/^-----BEGIN\s+/i.test(trimmed)) {
      i++;
      while (i < lines.length && !/^-----END\s+/i.test(lines[i].trim())) i++;
      i++;
      continue;
    }

    // Hostname
    const hostMatch = trimmed.match(/^hostname\s+(.+)$/i);
    if (hostMatch) {
      hostname = unquoteCiscoString(hostMatch[1]);
      i++;
      continue;
    }

    // Cisco SMB "vlan database" block
    if (/^vlan database$/i.test(trimmed)) {
      i++;
      while (i < lines.length) {
        const sub = lines[i].trim();
        if (sub === '!' || /^exit$/i.test(sub)) {
          i++;
          break;
        }
        const vMatch = sub.match(/^vlan\s+([\d,\-\s]+)$/i);
        if (vMatch) {
          for (const vid of parseVlanRangeString(vMatch[1])) ensureVlan(vid);
        }
        i++;
      }
      continue;
    }

    // Cisco IOS global "vlan <list>" block (not "vlan internal allocation..." or "interface vlan")
    const iosVlanMatch = rawLine.match(/^vlan\s+(\d[\d,\-]*)\s*$/i);
    if (iosVlanMatch) {
      const vids = parseVlanRangeString(iosVlanMatch[1]);
      for (const vid of vids) ensureVlan(vid);
      i++;
      let vlanBlockName = '';
      while (i < lines.length) {
        const subRaw = lines[i];
        const sub = subRaw.trim();
        if (!sub) {
          i++;
          continue;
        }
        if (sub === '!' || /^exit$/i.test(sub) || (!/^\s/.test(subRaw) && !/^name\s+/i.test(sub) && !/^state\s+/i.test(sub) && !/^remote-span$/i.test(sub))) {
          if (sub === '!' || /^exit$/i.test(sub)) i++;
          break;
        }
        const nameMatch = sub.match(/^name\s+(.+)$/i);
        if (nameMatch) vlanBlockName = unquoteCiscoString(nameMatch[1]);
        i++;
      }
      if (vlanBlockName && vids.length === 1) {
        ensureVlan(vids[0], vlanBlockName);
      }
      continue;
    }

    // Interface stanza
    const ifaceMatch = rawLine.match(/^interface\s+(.+)$/i);
    if (ifaceMatch && !/^interface\s+range\b/i.test(trimmed)) {
      const ifaceName = ifaceMatch[1].trim();
      const bodyLines = [];
      i++;
      while (i < lines.length) {
        const bodyRaw = lines[i];
        const bodyTrim = bodyRaw.trim();
        if (bodyTrim === '!' || /^exit$/i.test(bodyTrim)) {
          i++;
          break;
        }
        // Next top-level section without ! separator
        if (
          bodyTrim &&
          !/^\s/.test(bodyRaw) &&
          /^(?:interface\s+|vlan\s+|ip\s+default-gateway\b|router\s+|line\s+|macro\s+|end$)/i.test(bodyTrim)
        ) {
          break;
        }
        bodyLines.push(bodyRaw);
        i++;
      }
      rawInterfaces.push({ name: ifaceName, bodyLines });
      continue;
    }

    i++;
  }

  const interfaces = rawInterfaces.map(({ name, bodyLines }) => {
    const meta = classifyInterfaceName(name);
    const parsed = parseInterfaceBody(bodyLines, meta.kind);

    if (meta.kind === 'svi') {
      const vid = meta.portIndex;
      const label = parsed.vlanName && parsed.vlanName.trim()
        ? parsed.vlanName.trim()
        : parsed.description && parsed.description.trim()
          ? parsed.description.trim()
          : '';
      ensureVlan(vid, label);
    }
    if (parsed.accessVlan > 1) ensureVlan(parsed.accessVlan);
    if (parsed.nativeVlan > 1) ensureVlan(parsed.nativeVlan);
    if (/^\d+$/.test(parsed.voiceVlan)) ensureVlan(Number(parsed.voiceVlan));
    for (const tv of parsed.trunkVlans) ensureVlan(tv);

    const telemetry = showTech.portTelemetry.get(canonicalPortKey(name)) || null;
    if (telemetry && telemetry.mediaType && /combo|sfp|fiber|sr|lr|dac/i.test(telemetry.mediaType)) {
      meta.isComboOrFiber = true;
    }

    return {
      id: name.toLowerCase(),
      name,
      meta,
      telemetry,
      original: clonePortConfig(parsed),
      current: clonePortConfig(parsed),
      isNew: false
    };
  });

  // Heuristic for combo/uplink ports on fixed 28-port or 52-port switches (ports 25-28 or 49-52)
  const physPorts = interfaces.filter(p => p.meta.kind === 'physical');
  const maxPortIdx = physPorts.reduce((m, p) => Math.max(m, p.meta.portIndex || 0), 0);
  if (maxPortIdx >= 26 && maxPortIdx <= 28) {
    for (const p of physPorts) {
      if (p.meta.portIndex >= 25) p.meta.isUplinkTail = true;
    }
  } else if (maxPortIdx >= 50 && maxPortIdx <= 52) {
    for (const p of physPorts) {
      if (p.meta.portIndex >= 49) p.meta.isUplinkTail = true;
    }
  }

  interfaces.sort(compareInterfaces);

  const sortedVlans = Array.from(vlans.values()).sort((a, b) => a.id - b.id);

  return {
    hostname,
    detectedDialect,
    systemInfo: showTech.systemInfo,
    vlans: sortedVlans,
    originalVlanIds: new Set(sortedVlans.map(v => v.id)),
    originalVlanNames: new Map(sortedVlans.map(v => [v.id, v.name])),
    interfaces
  };
}

function normalizeCidrOrMask(ipInput) {
  const trimmed = String(ipInput || '').trim();
  if (!trimmed) return '';
  const cidrMatch = trimmed.match(/^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/);
  if (cidrMatch) {
    const prefix = Number(cidrMatch[2]);
    if (prefix >= 0 && prefix <= 32) {
      const maskNum = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
      const mask = [
        (maskNum >>> 24) & 255,
        (maskNum >>> 16) & 255,
        (maskNum >>> 8) & 255,
        maskNum & 255
      ].join('.');
      return `${cidrMatch[1]} ${mask}`;
    }
  }
  return trimmed;
}

function formatCiscoString(str, dialect) {
  const clean = String(str || '').replace(/[\r\n]+/g, ' ').replace(/"/g, '').trim();
  if (!clean) return '';
  if (dialect === 'smb' && /\s/.test(clean)) {
    return `"${clean}"`;
  }
  return clean;
}

function sameNumberArray(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sameStringArray(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Compute exact Cisco CLI commands needed to transition one interface from `fromCfg` to `toCfg`.
 */
function computePortDeltaLines(fromCfg, toCfg, kind, dialect, options = {}) {
  const incrementalTrunk = options.incrementalTrunk !== false;
  const cmds = [];

  // 1. SVI Name (SG300)
  if (kind === 'svi' && fromCfg.vlanName !== toCfg.vlanName) {
    if (!toCfg.vlanName.trim()) {
      cmds.push('no name');
    } else {
      cmds.push(`name ${formatCiscoString(toCfg.vlanName, 'smb')}`);
    }
  }

  // 2. Description
  if (fromCfg.description !== toCfg.description) {
    if (!toCfg.description.trim()) {
      cmds.push('no description');
    } else {
      cmds.push(`description ${formatCiscoString(toCfg.description, dialect)}`);
    }
  }

  // 3. Port Mode & L2/L3 Transitions
  if (kind !== 'svi') {
    const modeChanged = fromCfg.mode !== toCfg.mode;

    if (toCfg.mode === 'routed') {
      if (fromCfg.mode !== 'routed') {
        cmds.push('no switchport');
      }
    } else {
      if (fromCfg.mode === 'routed') {
        if (fromCfg.ipAddress || fromCfg.ipDhcp === 'enabled') {
          cmds.push('no ip address');
        }
        cmds.push('switchport');
      }

      // Clean up old trunk/access settings when switching L2 modes
      if (modeChanged && fromCfg.mode === 'trunk' && toCfg.mode === 'access') {
        if (!fromCfg.trunkAllowedAll && fromCfg.trunkVlans.length > 0) {
          if (dialect === 'smb') {
            cmds.push(...wrapVlanCommandLines(fromCfg.trunkVlans, 'switchport trunk allowed vlan remove'));
          } else {
            cmds.push('no switchport trunk allowed vlan');
          }
        }
        if (fromCfg.nativeVlan !== 1) {
          cmds.push('no switchport trunk native vlan');
        }
      } else if (modeChanged && fromCfg.mode === 'access' && toCfg.mode === 'trunk') {
        if (fromCfg.accessVlan !== 1) {
          cmds.push('no switchport access vlan');
        }
      }

      // Trunk encapsulation before "switchport mode trunk" on IOS
      if (toCfg.mode === 'trunk' && fromCfg.trunkEncap !== toCfg.trunkEncap) {
        if (toCfg.trunkEncap) {
          cmds.push(`switchport trunk encapsulation ${toCfg.trunkEncap}`);
        } else {
          cmds.push('no switchport trunk encapsulation');
        }
      }

      // Switchport mode command
      if (modeChanged) {
        if (toCfg.mode === 'access') cmds.push('switchport mode access');
        else if (toCfg.mode === 'trunk') cmds.push('switchport mode trunk');
        else if (toCfg.mode === 'general') cmds.push('switchport mode general');
        else if (toCfg.mode === 'dynamic-auto') cmds.push('switchport mode dynamic auto');
        else if (toCfg.mode === 'dynamic-desirable') cmds.push('switchport mode dynamic desirable');
        else if (toCfg.mode === 'default') cmds.push('no switchport mode');
      }

      // DTP nonegotiate
      if (fromCfg.nonegotiate !== toCfg.nonegotiate) {
        cmds.push(toCfg.nonegotiate ? 'switchport nonegotiate' : 'no switchport nonegotiate');
      }

      // Access & Voice VLANs
      if (toCfg.mode === 'access' || toCfg.mode === 'default' || toCfg.mode === 'dynamic-auto' || toCfg.mode === 'dynamic-desirable') {
        if (fromCfg.accessVlan !== toCfg.accessVlan || (modeChanged && toCfg.mode === 'access' && toCfg.accessVlan !== 1)) {
          if (toCfg.accessVlan === 1) {
            if (fromCfg.accessVlan !== 1) cmds.push('no switchport access vlan');
          } else {
            cmds.push(`switchport access vlan ${toCfg.accessVlan}`);
          }
        }
      }

      if (fromCfg.voiceVlan !== toCfg.voiceVlan) {
        if (!toCfg.voiceVlan) {
          cmds.push(dialect === 'smb' && fromCfg.voiceVlan === 'enable' ? 'no voice vlan enable' : 'no switchport voice vlan');
        } else if (toCfg.voiceVlan === 'enable' && dialect === 'smb') {
          cmds.push('voice vlan enable');
        } else {
          cmds.push(`switchport voice vlan ${toCfg.voiceVlan}`);
        }
      }

      // Trunk Native & Allowed VLANs
      if (toCfg.mode === 'trunk' || toCfg.mode === 'general') {
        const trunkKeyword = toCfg.mode === 'general' ? 'general' : 'trunk';

        if (fromCfg.nativeVlan !== toCfg.nativeVlan || (modeChanged && toCfg.nativeVlan !== 1)) {
          if (toCfg.nativeVlan === 1) {
            if (fromCfg.nativeVlan !== 1) cmds.push('no switchport trunk native vlan');
          } else {
            cmds.push(`switchport trunk native vlan ${toCfg.nativeVlan}`);
          }
        }

        const wasTrunkWithList = (fromCfg.mode === 'trunk' || fromCfg.mode === 'general') && !fromCfg.trunkAllowedAll;
        const allowedChanged =
          fromCfg.trunkAllowedAll !== toCfg.trunkAllowedAll ||
          !sameNumberArray(fromCfg.trunkVlans, toCfg.trunkVlans) ||
          (modeChanged && !toCfg.trunkAllowedAll);

        if (allowedChanged) {
          if (toCfg.trunkAllowedAll) {
            if (dialect === 'smb') {
              cmds.push(`switchport ${trunkKeyword} allowed vlan all`);
            } else {
              cmds.push(`no switchport ${trunkKeyword} allowed vlan`);
            }
          } else if (toCfg.trunkVlans.length === 0) {
            if (dialect === 'smb' && wasTrunkWithList && fromCfg.trunkVlans.length > 0) {
              cmds.push(...wrapVlanCommandLines(fromCfg.trunkVlans, `switchport ${trunkKeyword} allowed vlan remove`));
            } else {
              cmds.push(`switchport ${trunkKeyword} allowed vlan none`);
            }
          } else if (dialect === 'smb') {
            // SG300 / SMB always uses add / remove lists
            const prevSet = wasTrunkWithList ? new Set(fromCfg.trunkVlans) : new Set();
            const nextSet = new Set(toCfg.trunkVlans);
            const toAdd = toCfg.trunkVlans.filter(v => !prevSet.has(v));
            const toRemove = wasTrunkWithList ? fromCfg.trunkVlans.filter(v => !nextSet.has(v)) : [];
            if (toRemove.length > 0) {
              cmds.push(...wrapVlanCommandLines(toRemove, `switchport ${trunkKeyword} allowed vlan remove`));
            }
            if (toAdd.length > 0) {
              cmds.push(...wrapVlanCommandLines(toAdd, `switchport ${trunkKeyword} allowed vlan add`));
            }
          } else {
            // Catalyst IOS / IOS-XE
            if (incrementalTrunk && wasTrunkWithList && fromCfg.trunkVlans.length > 0) {
              const prevSet = new Set(fromCfg.trunkVlans);
              const nextSet = new Set(toCfg.trunkVlans);
              const toAdd = toCfg.trunkVlans.filter(v => !prevSet.has(v));
              const toRemove = fromCfg.trunkVlans.filter(v => !nextSet.has(v));
              if (toAdd.length > 0) {
                cmds.push(...wrapVlanCommandLines(toAdd, `switchport ${trunkKeyword} allowed vlan add`));
              }
              if (toRemove.length > 0) {
                cmds.push(...wrapVlanCommandLines(toRemove, `switchport ${trunkKeyword} allowed vlan remove`));
              }
            } else {
              // Fresh trunk or full-replace mode: set exact list in first line + "add" for wrapped lines
              const wrapped = wrapVlanCommandLines(toCfg.trunkVlans, '');
              wrapped.forEach((chunk, idx) => {
                const listPart = chunk.trim();
                if (idx === 0) cmds.push(`switchport ${trunkKeyword} allowed vlan ${listPart}`);
                else cmds.push(`switchport ${trunkKeyword} allowed vlan add ${listPart}`);
              });
            }
          }
        }
      }
    }
  }

  // 4. L3 / SVI Settings
  if (kind === 'svi' || toCfg.mode === 'routed') {
    if (fromCfg.vrf !== toCfg.vrf) {
      if (!toCfg.vrf) cmds.push(`no vrf forwarding ${fromCfg.vrf}`);
      else cmds.push(`vrf forwarding ${toCfg.vrf}`);
    }

    const fromIp = normalizeCidrOrMask(fromCfg.ipAddress);
    const toIp = normalizeCidrOrMask(toCfg.ipAddress);
    if (fromCfg.ipDhcp !== toCfg.ipDhcp || fromIp !== toIp) {
      if (toCfg.ipDhcp === 'enabled') {
        cmds.push('ip address dhcp');
      } else {
        if (toIp) {
          cmds.push(`ip address ${toIp}`);
        } else if (fromIp || fromCfg.ipDhcp === 'enabled') {
          cmds.push('no ip address');
        }
        if (fromCfg.ipDhcp !== toCfg.ipDhcp && toCfg.ipDhcp === 'disabled') {
          cmds.push('no ip address dhcp');
        }
      }
    }

    if (!sameStringArray(fromCfg.helperAddresses, toCfg.helperAddresses)) {
      for (const oldH of fromCfg.helperAddresses) {
        if (!toCfg.helperAddresses.includes(oldH)) cmds.push(`no ip helper-address ${oldH}`);
      }
      for (const newH of toCfg.helperAddresses) {
        if (!fromCfg.helperAddresses.includes(newH)) cmds.push(`ip helper-address ${newH}`);
      }
    }

    if (fromCfg.ipRedirects !== toCfg.ipRedirects) {
      cmds.push(toCfg.ipRedirects === 'disabled' ? 'no ip redirects' : 'ip redirects');
    }
    if (fromCfg.ipProxyArp !== toCfg.ipProxyArp) {
      cmds.push(toCfg.ipProxyArp === 'disabled' ? 'no ip proxy-arp' : 'ip proxy-arp');
    }
  }

  // 5. Physical / L1 / PoE / Discovery
  if (fromCfg.speed !== toCfg.speed) {
    cmds.push(toCfg.speed ? `speed ${toCfg.speed}` : 'no speed');
  }
  if (fromCfg.duplex !== toCfg.duplex) {
    cmds.push(toCfg.duplex ? `duplex ${toCfg.duplex}` : 'no duplex');
  }
  if (fromCfg.flowcontrol !== toCfg.flowcontrol) {
    cmds.push(toCfg.flowcontrol ? `flowcontrol ${toCfg.flowcontrol}` : 'no flowcontrol');
  }
  if (fromCfg.poe !== toCfg.poe) {
    cmds.push(toCfg.poe ? `power inline ${toCfg.poe}` : 'no power inline');
  }
  if (fromCfg.mtu !== toCfg.mtu) {
    cmds.push(toCfg.mtu ? `mtu ${toCfg.mtu}` : 'no mtu');
  }
  if (fromCfg.lldpTx !== toCfg.lldpTx) {
    cmds.push(toCfg.lldpTx ? 'lldp transmit' : 'no lldp transmit');
  }
  if (fromCfg.lldpRx !== toCfg.lldpRx) {
    cmds.push(toCfg.lldpRx ? 'lldp receive' : 'no lldp receive');
  }
  if (fromCfg.cdpEnable !== toCfg.cdpEnable) {
    cmds.push(toCfg.cdpEnable ? 'cdp enable' : 'no cdp enable');
  }

  // 6. Spanning Tree
  if (fromCfg.stpEnabled !== toCfg.stpEnabled) {
    cmds.push(toCfg.stpEnabled ? 'no spanning-tree disable' : 'spanning-tree disable');
  }
  if (fromCfg.portfast !== toCfg.portfast) {
    if (!toCfg.portfast) {
      cmds.push('no spanning-tree portfast');
    } else if (toCfg.portfast === 'trunk') {
      cmds.push(dialect === 'smb' ? 'spanning-tree portfast' : 'spanning-tree portfast trunk');
    } else if (toCfg.portfast === 'disable') {
      cmds.push('spanning-tree portfast disable');
    } else {
      cmds.push('spanning-tree portfast');
    }
  }
  if (fromCfg.bpduguard !== toCfg.bpduguard) {
    cmds.push(toCfg.bpduguard ? `spanning-tree bpduguard ${toCfg.bpduguard}` : 'no spanning-tree bpduguard');
  }
  if (fromCfg.bpdufilter !== toCfg.bpdufilter) {
    cmds.push(toCfg.bpdufilter ? `spanning-tree bpdufilter ${toCfg.bpdufilter}` : 'no spanning-tree bpdufilter');
  }
  if (fromCfg.stpGuard !== toCfg.stpGuard) {
    cmds.push(toCfg.stpGuard ? `spanning-tree guard ${toCfg.stpGuard}` : 'no spanning-tree guard');
  }
  if (fromCfg.stpCost !== toCfg.stpCost) {
    cmds.push(toCfg.stpCost ? `spanning-tree cost ${toCfg.stpCost}` : 'no spanning-tree cost');
  }
  if (fromCfg.stpPriority !== toCfg.stpPriority) {
    cmds.push(toCfg.stpPriority ? `spanning-tree port-priority ${toCfg.stpPriority}` : 'no spanning-tree port-priority');
  }

  // 7. EtherChannel / LAG
  if (fromCfg.channelGroup !== toCfg.channelGroup || (toCfg.channelGroup && fromCfg.channelMode !== toCfg.channelMode)) {
    if (fromCfg.channelGroup && fromCfg.channelGroup !== toCfg.channelGroup) {
      cmds.push('no channel-group');
    }
    if (toCfg.channelGroup) {
      const mode = toCfg.channelMode || (dialect === 'smb' ? 'auto' : 'active');
      cmds.push(`channel-group ${toCfg.channelGroup} mode ${mode}`);
    }
  }

  // 8. Security, Trust & 802.1X
  if (fromCfg.protectedPort !== toCfg.protectedPort) {
    const kw = dialect === 'smb' ? 'switchport protected-port' : 'switchport protected';
    cmds.push(toCfg.protectedPort ? kw : `no ${kw}`);
  }

  if (
    fromCfg.portSecurity !== toCfg.portSecurity ||
    fromCfg.portSecurityMax !== toCfg.portSecurityMax ||
    fromCfg.portSecurityViolation !== toCfg.portSecurityViolation ||
    fromCfg.portSecuritySticky !== toCfg.portSecuritySticky
  ) {
    if (!toCfg.portSecurity) {
      if (fromCfg.portSecuritySticky) cmds.push('no switchport port-security mac-address sticky');
      if (fromCfg.portSecurityViolation) cmds.push('no switchport port-security violation');
      if (fromCfg.portSecurityMax) cmds.push('no switchport port-security maximum');
      if (fromCfg.portSecurity) cmds.push('no switchport port-security');
    } else {
      if (!fromCfg.portSecurity) cmds.push('switchport port-security');
      if (fromCfg.portSecurityMax !== toCfg.portSecurityMax) {
        cmds.push(toCfg.portSecurityMax ? `switchport port-security maximum ${toCfg.portSecurityMax}` : 'no switchport port-security maximum');
      }
      if (fromCfg.portSecurityViolation !== toCfg.portSecurityViolation) {
        cmds.push(
          toCfg.portSecurityViolation
            ? `switchport port-security violation ${toCfg.portSecurityViolation}`
            : 'no switchport port-security violation'
        );
      }
      if (fromCfg.portSecuritySticky !== toCfg.portSecuritySticky) {
        cmds.push(
          toCfg.portSecuritySticky
            ? 'switchport port-security mac-address sticky'
            : 'no switchport port-security mac-address sticky'
        );
      }
    }
  }

  if (fromCfg.dhcpSnoopingTrust !== toCfg.dhcpSnoopingTrust) {
    cmds.push(toCfg.dhcpSnoopingTrust ? 'ip dhcp snooping trust' : 'no ip dhcp snooping trust');
  }
  if (fromCfg.dhcpSnoopingRate !== toCfg.dhcpSnoopingRate) {
    cmds.push(toCfg.dhcpSnoopingRate ? `ip dhcp snooping limit rate ${toCfg.dhcpSnoopingRate}` : 'no ip dhcp snooping limit rate');
  }
  if (fromCfg.arpInspectionTrust !== toCfg.arpInspectionTrust) {
    cmds.push(toCfg.arpInspectionTrust ? 'ip arp inspection trust' : 'no ip arp inspection trust');
  }
  if (fromCfg.ipSourceGuard !== toCfg.ipSourceGuard) {
    cmds.push(toCfg.ipSourceGuard ? 'ip verify source' : 'no ip verify source');
  }
  if (fromCfg.stormBroadcast !== toCfg.stormBroadcast) {
    cmds.push(toCfg.stormBroadcast ? `storm-control broadcast level ${toCfg.stormBroadcast}` : 'no storm-control broadcast');
  }
  if (fromCfg.stormMulticast !== toCfg.stormMulticast) {
    cmds.push(toCfg.stormMulticast ? `storm-control multicast level ${toCfg.stormMulticast}` : 'no storm-control multicast');
  }

  if (fromCfg.dot1x !== toCfg.dot1x || fromCfg.dot1xHostMode !== toCfg.dot1xHostMode) {
    if (toCfg.dot1x === 'off') {
      if (fromCfg.dot1x === 'dot1x-mab' || fromCfg.dot1x === 'dot1x-only') cmds.push('no dot1x pae authenticator');
      if (fromCfg.dot1x === 'dot1x-mab' || fromCfg.dot1x === 'mab-only') cmds.push('no mab');
      cmds.push('no authentication port-control');
      if (fromCfg.dot1xHostMode) cmds.push('no authentication host-mode');
    } else {
      if (toCfg.dot1xHostMode && fromCfg.dot1xHostMode !== toCfg.dot1xHostMode) {
        cmds.push(`authentication host-mode ${toCfg.dot1xHostMode}`);
      } else if (!toCfg.dot1xHostMode && fromCfg.dot1xHostMode) {
        cmds.push('no authentication host-mode');
      }
      if (fromCfg.dot1x === 'off') cmds.push('authentication port-control auto');

      const wantMab = toCfg.dot1x === 'dot1x-mab' || toCfg.dot1x === 'mab-only';
      const hadMab = fromCfg.dot1x === 'dot1x-mab' || fromCfg.dot1x === 'mab-only';
      if (wantMab && !hadMab) cmds.push('mab');
      if (!wantMab && hadMab) cmds.push('no mab');

      const wantDot1x = toCfg.dot1x === 'dot1x-mab' || toCfg.dot1x === 'dot1x-only';
      const hadDot1x = fromCfg.dot1x === 'dot1x-mab' || fromCfg.dot1x === 'dot1x-only';
      if (wantDot1x && !hadDot1x) cmds.push('dot1x pae authenticator');
      if (!wantDot1x && hadDot1x) cmds.push('no dot1x pae authenticator');
    }
  }

  // 9. Custom raw lines
  if (!sameStringArray(fromCfg.customLines, toCfg.customLines)) {
    for (const oldLine of fromCfg.customLines) {
      if (!toCfg.customLines.includes(oldLine)) {
        cmds.push(oldLine.startsWith('no ') ? oldLine.slice(3) : `no ${oldLine}`);
      }
    }
    for (const newLine of toCfg.customLines) {
      if (!fromCfg.customLines.includes(newLine)) {
        cmds.push(newLine);
      }
    }
  }

  // 10. Admin State LAST (best practice: configure VLAN/STP/security first, then bring port up/down!)
  if (fromCfg.shutdown !== toCfg.shutdown) {
    cmds.push(toCfg.shutdown ? 'shutdown' : 'no shutdown');
  }

  return cmds;
}

/**
 * Render the complete resulting stanza for a single interface.
 */
function renderFullInterfaceStanza(port, dialect) {
  const cfg = port.current;
  const kind = port.meta.kind;
  const lines = [`interface ${port.name}`];

  if (kind === 'svi' && cfg.vlanName) {
    lines.push(` name ${formatCiscoString(cfg.vlanName, 'smb')}`);
  }
  if (cfg.description) {
    lines.push(` description ${formatCiscoString(cfg.description, dialect)}`);
  }

  if (kind !== 'svi') {
    if (cfg.mode === 'routed') {
      lines.push(' no switchport');
    } else {
      if (cfg.mode === 'trunk' && cfg.trunkEncap) {
        lines.push(` switchport trunk encapsulation ${cfg.trunkEncap}`);
      }
      if (cfg.mode === 'access') lines.push(' switchport mode access');
      else if (cfg.mode === 'trunk' && (dialect === 'ios' || cfg.hadExplicitModeLine)) lines.push(' switchport mode trunk');
      else if (cfg.mode === 'general') lines.push(' switchport mode general');
      else if (cfg.mode === 'dynamic-auto') lines.push(' switchport mode dynamic auto');
      else if (cfg.mode === 'dynamic-desirable') lines.push(' switchport mode dynamic desirable');

      if (cfg.nonegotiate) lines.push(' switchport nonegotiate');

      if (cfg.mode === 'access' && cfg.accessVlan !== 1) {
        lines.push(` switchport access vlan ${cfg.accessVlan}`);
      }
      if (cfg.voiceVlan) {
        lines.push(cfg.voiceVlan === 'enable' && dialect === 'smb' ? ' voice vlan enable' : ` switchport voice vlan ${cfg.voiceVlan}`);
      }
      if (cfg.mode === 'trunk' || cfg.mode === 'general') {
        const kw = cfg.mode === 'general' ? 'general' : 'trunk';
        if (cfg.nativeVlan !== 1) {
          lines.push(` switchport trunk native vlan ${cfg.nativeVlan}`);
        }
        if (!cfg.trunkAllowedAll) {
          if (cfg.trunkVlans.length === 0) {
            lines.push(` switchport ${kw} allowed vlan none`);
          } else if (dialect === 'smb') {
            for (const l of wrapVlanCommandLines(cfg.trunkVlans, `switchport ${kw} allowed vlan add`)) {
              lines.push(` ${l}`);
            }
          } else {
            const wrapped = wrapVlanCommandLines(cfg.trunkVlans, '');
            wrapped.forEach((chunk, idx) => {
              const part = chunk.trim();
              lines.push(idx === 0 ? ` switchport ${kw} allowed vlan ${part}` : ` switchport ${kw} allowed vlan add ${part}`);
            });
          }
        }
      }
    }
  }

  if (kind === 'svi' || cfg.mode === 'routed') {
    if (cfg.vrf) lines.push(` vrf forwarding ${cfg.vrf}`);
    if (cfg.ipDhcp === 'enabled') {
      lines.push(' ip address dhcp');
    } else {
      if (cfg.ipAddress) lines.push(` ip address ${normalizeCidrOrMask(cfg.ipAddress)}`);
      if (cfg.ipDhcp === 'disabled') lines.push(' no ip address dhcp');
    }
    for (const h of cfg.helperAddresses) lines.push(` ip helper-address ${h}`);
    if (cfg.ipRedirects === 'disabled') lines.push(' no ip redirects');
    if (cfg.ipProxyArp === 'disabled') lines.push(' no ip proxy-arp');
  }

  if (cfg.speed) lines.push(` speed ${cfg.speed}`);
  if (cfg.duplex) lines.push(` duplex ${cfg.duplex}`);
  if (cfg.flowcontrol) lines.push(` flowcontrol ${cfg.flowcontrol}`);
  if (cfg.poe) lines.push(` power inline ${cfg.poe}`);
  if (cfg.mtu) lines.push(` mtu ${cfg.mtu}`);
  if (!cfg.lldpTx) lines.push(' no lldp transmit');
  if (!cfg.lldpRx) lines.push(' no lldp receive');
  if (!cfg.cdpEnable) lines.push(' no cdp enable');

  if (!cfg.stpEnabled) lines.push(' spanning-tree disable');
  if (cfg.portfast === 'trunk') lines.push(dialect === 'smb' ? ' spanning-tree portfast' : ' spanning-tree portfast trunk');
  else if (cfg.portfast === 'disable') lines.push(' spanning-tree portfast disable');
  else if (cfg.portfast === 'edge') lines.push(' spanning-tree portfast');

  if (cfg.bpduguard) lines.push(` spanning-tree bpduguard ${cfg.bpduguard}`);
  if (cfg.bpdufilter) lines.push(` spanning-tree bpdufilter ${cfg.bpdufilter}`);
  if (cfg.stpGuard) lines.push(` spanning-tree guard ${cfg.stpGuard}`);
  if (cfg.stpCost) lines.push(` spanning-tree cost ${cfg.stpCost}`);
  if (cfg.stpPriority) lines.push(` spanning-tree port-priority ${cfg.stpPriority}`);

  if (cfg.channelGroup) {
    lines.push(` channel-group ${cfg.channelGroup} mode ${cfg.channelMode || (dialect === 'smb' ? 'auto' : 'active')}`);
  }
  if (cfg.protectedPort) {
    lines.push(dialect === 'smb' ? ' switchport protected-port' : ' switchport protected');
  }
  if (cfg.portSecurity) {
    lines.push(' switchport port-security');
    if (cfg.portSecurityMax) lines.push(` switchport port-security maximum ${cfg.portSecurityMax}`);
    if (cfg.portSecurityViolation) lines.push(` switchport port-security violation ${cfg.portSecurityViolation}`);
    if (cfg.portSecuritySticky) lines.push(' switchport port-security mac-address sticky');
  }
  if (cfg.dhcpSnoopingTrust) lines.push(' ip dhcp snooping trust');
  if (cfg.dhcpSnoopingRate) lines.push(` ip dhcp snooping limit rate ${cfg.dhcpSnoopingRate}`);
  if (cfg.arpInspectionTrust) lines.push(' ip arp inspection trust');
  if (cfg.ipSourceGuard) lines.push(' ip verify source');
  if (cfg.stormBroadcast) lines.push(` storm-control broadcast level ${cfg.stormBroadcast}`);
  if (cfg.stormMulticast) lines.push(` storm-control multicast level ${cfg.stormMulticast}`);

  if (cfg.dot1x !== 'off') {
    if (cfg.dot1xHostMode) lines.push(` authentication host-mode ${cfg.dot1xHostMode}`);
    lines.push(' authentication port-control auto');
    if (cfg.dot1x === 'dot1x-mab' || cfg.dot1x === 'mab-only') lines.push(' mab');
    if (cfg.dot1x === 'dot1x-mab' || cfg.dot1x === 'dot1x-only') lines.push(' dot1x pae authenticator');
  }

  for (const c of cfg.customLines) lines.push(` ${c}`);
  if (cfg.shutdown) lines.push(' shutdown');

  lines.push('!');
  return lines.join('\n');
}

/**
 * Group consecutive port names sharing a common prefix into valid Cisco `interface range` expressions.
 * Example IOS: ["GigabitEthernet1/0/13", "GigabitEthernet1/0/15", "GigabitEthernet1/0/16"]
 *   -> "interface range GigabitEthernet1/0/13, GigabitEthernet1/0/15 - 16"
 * Example SMB: ["gigabitethernet13", "gigabitethernet15", "gigabitethernet16"]
 *   -> "interface range gigabitethernet13,gigabitethernet15-16"
 */
function buildInterfaceRangeHeaders(portNames, dialect) {
  // Group by prefix before final port number (e.g. "GigabitEthernet1/0/" or "gigabitethernet")
  const prefixBuckets = new Map();
  const nonGroupable = [];

  for (const name of portNames) {
    const m = name.match(/^([A-Za-z]+(?:\d+\/)*)(\d+)$/);
    if (!m || /^(?:vlan|port-channel|po)/i.test(name)) {
      nonGroupable.push(name);
      continue;
    }
    const prefix = m[1];
    const num = Number(m[2]);
    if (!prefixBuckets.has(prefix)) prefixBuckets.set(prefix, []);
    prefixBuckets.get(prefix).push({ name, num });
  }

  const headers = [];

  for (const [prefix, items] of prefixBuckets.entries()) {
    if (items.length === 1) {
      headers.push(`interface ${items[0].name}`);
      continue;
    }
    items.sort((a, b) => a.num - b.num);
    const segments = [];
    let start = items[0].num;
    let prev = items[0].num;
    for (let i = 1; i < items.length; i++) {
      if (items[i].num === prev + 1) {
        prev = items[i].num;
      } else {
        segments.push({ start, end: prev });
        start = items[i].num;
        prev = items[i].num;
      }
    }
    segments.push({ start, end: prev });

    if (dialect === 'smb') {
      // Cisco SG300 / SMB requires repeating interface type after comma: gigabitethernet13,gigabitethernet15-16
      const expr = segments
        .map(s => (s.start === s.end ? `${prefix}${s.start}` : `${prefix}${s.start}-${s.end}`))
        .join(',');
      headers.push(`interface range ${expr}`);
    } else {
      // Cisco IOS / IOS-XE: GigabitEthernet1/0/13 , GigabitEthernet1/0/15 - 16 (max 5 comma-separated ranges per command!)
      for (let chunkStart = 0; chunkStart < segments.length; chunkStart += 5) {
        const chunk = segments.slice(chunkStart, chunkStart + 5);
        const expr = chunk
          .map(s => (s.start === s.end ? `${prefix}${s.start}` : `${prefix}${s.start} - ${s.end}`))
          .join(', ');
        headers.push(`interface range ${expr}`);
      }
    }
  }

  for (const name of nonGroupable) {
    headers.push(`interface ${name}`);
  }

  return headers;
}

/**
 * Check if a port currently differs from its original parsed configuration.
 */
function isPortModified(port, dialect) {
  if (port.isNew) return true;
  return computePortDeltaLines(port.original, port.current, port.meta.kind, dialect).length > 0;
}

/**
 * Generate full paste-ready Delta CLI (or Rollback CLI when `rollback: true`).
 */
function generatePasteCli(model, dialect, options = {}) {
  const {
    includeWrapper = true,
    includeSave = false,
    incrementalTrunk = true,
    useInterfaceRange = true,
    includeComments = false,
    rollback = false
  } = options;

  const outLines = [];
  let modifiedPortsCount = 0;
  let commandLinesCount = 0;

  // 1. New or renamed VLANs (forward mode)
  const newVlans = model.vlans.filter(v => !model.originalVlanIds.has(v.id));
  const renamedExistingVlans = model.vlans.filter(
    v => model.originalVlanIds.has(v.id) && v.id !== 1 && model.originalVlanNames.get(v.id) !== v.name
  );

  if (!rollback) {
    if (newVlans.length > 0) {
      if (dialect === 'smb') {
        if (includeComments) outLines.push('! Opprett nye VLAN i VLAN-databasen');
        outLines.push('vlan database');
        for (const line of wrapVlanCommandLines(newVlans.map(v => v.id), 'vlan')) {
          outLines.push(` ${line}`);
          commandLinesCount++;
        }
        outLines.push('exit');
        outLines.push('!');
        for (const v of newVlans) {
          if (v.name && v.name !== `VLAN${String(v.id).padStart(4, '0')}`) {
            outLines.push(`interface vlan ${v.id}`);
            outLines.push(` name ${formatCiscoString(v.name, 'smb')}`);
            outLines.push('exit');
            outLines.push('!');
            commandLinesCount += 2;
          }
        }
      } else {
        if (includeComments) outLines.push('! Opprett nye VLAN');
        for (const v of newVlans) {
          outLines.push(`vlan ${v.id}`);
          commandLinesCount++;
          if (v.name) {
            outLines.push(` name ${formatCiscoString(v.name, 'ios').replace(/\s+/g, '_')}`);
            commandLinesCount++;
          }
          outLines.push('exit');
          outLines.push('!');
        }
      }
    }

    for (const v of renamedExistingVlans) {
      if (dialect === 'smb') {
        // Skip if already covered by an explicit SVI interface in model.interfaces
        const hasSvi = model.interfaces.some(p => p.meta.kind === 'svi' && p.meta.portIndex === v.id);
        if (!hasSvi) {
          outLines.push(`interface vlan ${v.id}`);
          outLines.push(` name ${formatCiscoString(v.name, 'smb')}`);
          outLines.push('exit');
          outLines.push('!');
          commandLinesCount += 2;
        }
      } else {
        outLines.push(`vlan ${v.id}`);
        outLines.push(` name ${formatCiscoString(v.name, 'ios').replace(/\s+/g, '_')}`);
        outLines.push('exit');
        outLines.push('!');
        commandLinesCount += 2;
      }
    }
  }

  // 2. Interface Deltas
  const portDeltas = [];
  for (const port of model.interfaces) {
    if (rollback && port.isNew) {
      modifiedPortsCount++;
      portDeltas.push({
        port,
        isRemoval: true,
        cmds: [`no interface ${port.name}`]
      });
      continue;
    }

    const fromCfg = rollback ? port.current : port.original;
    const toCfg = rollback ? port.original : port.current;
    const cmds = port.isNew && !rollback
      ? renderFullInterfaceStanza(port, dialect)
          .split('\n')
          .slice(1, -1)
          .map(l => l.trim())
      : computePortDeltaLines(fromCfg, toCfg, port.meta.kind, dialect, { incrementalTrunk });

    if (cmds.length > 0 || (port.isNew && !rollback)) {
      modifiedPortsCount++;
      portDeltas.push({ port, isRemoval: false, cmds });
    }
  }

  // Group identical command lists if useInterfaceRange is enabled
  if (useInterfaceRange) {
    const signatureGroups = new Map();
    const orderedEntries = [];

    for (const entry of portDeltas) {
      if (entry.isRemoval || entry.port.meta.kind !== 'physical' || entry.cmds.length === 0) {
        orderedEntries.push({ type: 'single', entry });
        continue;
      }
      const sig = entry.cmds.join('\n');
      if (!signatureGroups.has(sig)) {
        const group = { cmds: entry.cmds, ports: [] };
        signatureGroups.set(sig, group);
        orderedEntries.push({ type: 'group', group });
      }
      signatureGroups.get(sig).ports.push(entry.port);
    }

    for (const item of orderedEntries) {
      if (item.type === 'single') {
        const { port, isRemoval, cmds } = item.entry;
        if (isRemoval) {
          outLines.push(cmds[0]);
          outLines.push('!');
          commandLinesCount++;
        } else {
          if (includeComments && port.current.description) {
            outLines.push(`! ${port.shortLabel || port.meta.shortLabel}: ${port.current.description}`);
          }
          outLines.push(`interface ${port.name}`);
          for (const c of cmds) outLines.push(` ${c}`);
          outLines.push('exit');
          outLines.push('!');
          commandLinesCount += cmds.length + 1;
        }
      } else {
        const { cmds, ports } = item.group;
        if (ports.length === 1) {
          const port = ports[0];
          if (includeComments && port.current.description) {
            outLines.push(`! ${port.meta.shortLabel}: ${port.current.description}`);
          }
          outLines.push(`interface ${port.name}`);
          for (const c of cmds) outLines.push(` ${c}`);
          outLines.push('exit');
          outLines.push('!');
          commandLinesCount += cmds.length + 1;
        } else {
          const rangeHeaders = buildInterfaceRangeHeaders(ports.map(p => p.name), dialect);
          for (const hdr of rangeHeaders) {
            if (includeComments) {
              outLines.push(`! Felles konfigurasjon på ${ports.length} porter`);
            }
            outLines.push(hdr);
            for (const c of cmds) outLines.push(` ${c}`);
            outLines.push('exit');
            outLines.push('!');
            commandLinesCount += cmds.length + 1;
          }
        }
      }
    }
  } else {
    for (const { port, isRemoval, cmds } of portDeltas) {
      if (isRemoval) {
        outLines.push(cmds[0]);
        outLines.push('!');
        commandLinesCount++;
      } else {
        if (includeComments && port.current.description) {
          outLines.push(`! ${port.meta.shortLabel}: ${port.current.description}`);
        }
        outLines.push(`interface ${port.name}`);
        for (const c of cmds) outLines.push(` ${c}`);
        outLines.push('exit');
        outLines.push('!');
        commandLinesCount += cmds.length + 1;
      }
    }
  }

  // 3. Rollback of newly created VLANs (after removing them from interfaces)
  if (rollback && newVlans.length > 0) {
    if (dialect === 'smb') {
      for (const v of newVlans) {
        outLines.push(`no interface vlan ${v.id}`);
        commandLinesCount++;
      }
      outLines.push('vlan database');
      for (const line of wrapVlanCommandLines(newVlans.map(v => v.id), 'no vlan')) {
        outLines.push(` ${line}`);
        commandLinesCount++;
      }
      outLines.push('exit');
      outLines.push('!');
    } else {
      for (const line of wrapVlanCommandLines(newVlans.map(v => v.id), 'no vlan')) {
        outLines.push(line);
        commandLinesCount++;
      }
      outLines.push('!');
    }
  }

  if (outLines.length === 0) {
    return {
      text: '',
      modifiedPortsCount: 0,
      newVlansCount: newVlans.length,
      commandLinesCount: 0
    };
  }

  // Trim trailing '!'
  while (outLines.length > 0 && outLines[outLines.length - 1] === '!') {
    outLines.pop();
  }

  const finalLines = [];
  if (includeWrapper) {
    finalLines.push('configure terminal');
    finalLines.push('!');
  }
  finalLines.push(...outLines);
  if (includeWrapper) {
    finalLines.push('!');
    finalLines.push('end');
  }
  if (includeSave) {
    finalLines.push(dialect === 'smb' ? 'copy running-config startup-config' : 'write memory');
  }

  return {
    text: finalLines.join('\n'),
    modifiedPortsCount,
    newVlansCount: newVlans.length,
    commandLinesCount
  };
}

/**
 * Generate visual Before vs After diff entries for all modified interfaces.
 */
function generateInterfaceDiffs(model, dialect) {
  const diffs = [];
  for (const port of model.interfaces) {
    if (!isPortModified(port, dialect)) continue;
    const beforeLines = port.isNew
      ? []
      : renderFullInterfaceStanza({ ...port, current: port.original }, dialect).split('\n');
    const afterLines = renderFullInterfaceStanza(port, dialect).split('\n');

    const beforeSet = new Set(beforeLines);
    const afterSet = new Set(afterLines);
    const merged = [];

    merged.push({ type: 'header', text: `interface ${port.name}` });
    for (const line of beforeLines.slice(1, -1)) {
      if (!afterSet.has(line)) merged.push({ type: 'removed', text: `- ${line.trim()}` });
    }
    for (const line of afterLines.slice(1, -1)) {
      if (!beforeSet.has(line)) merged.push({ type: 'added', text: `+ ${line.trim()}` });
      else merged.push({ type: 'context', text: `  ${line.trim()}` });
    }

    diffs.push({
      portId: port.id,
      portName: port.name,
      shortLabel: port.meta.shortLabel,
      lines: merged
    });
  }
  return diffs;
}

/**
 * Analyze an interface for operational / security warnings (great for live workshop demos).
 */
function auditPort(port, model) {
  const cfg = port.current;
  const kind = port.meta.kind;
  const findings = [];

  if (kind === 'svi') return findings;

  // 1. Unused/vacant description while port is administratively UP
  const unusedRe = /\b(tom|unused|ledig|free|not[\s_-]*in[\s_-]*use|ubrukt)\b/i;
  if (!cfg.shutdown && unusedRe.test(cfg.description || '')) {
    findings.push({
      severity: 'warn',
      code: 'UNUSED_OPEN',
      title: 'Ubrukt port er åpen (no shutdown)',
      detail: `Porten er merket "${cfg.description}", men står administrativt oppe${cfg.accessVlan === 1 ? ' på standard VLAN 1' : ''}.`
    });
  }

  // 2. Contradictory STP config (e.g. spanning-tree disable + portfast/bpduguard)
  if (!cfg.stpEnabled && (cfg.portfast || cfg.bpduguard === 'enable')) {
    findings.push({
      severity: 'warn',
      code: 'STP_CONFLICT',
      title: 'STP deaktivert sammen med PortFast/BPDU Guard',
      detail: '"spanning-tree disable" overstyrer PortFast og BPDU Guard på porten.'
    });
  }

  // 3. BPDU Guard enabled on a Trunk port
  if ((cfg.mode === 'trunk' || cfg.mode === 'general') && cfg.bpduguard === 'enable' && cfg.stpEnabled) {
    findings.push({
      severity: 'info',
      code: 'TRUNK_BPDUGUARD',
      title: 'BPDU Guard aktiv på trunk-port',
      detail: 'Hvis tilkoblet utstyr (switch/brannmur-bro) sender BPDU, går porten i err-disable.'
    });
  }

  // 4. Description mentions bond / LAG / LACP, but channel-group is missing
  if (
    kind === 'physical' &&
    !cfg.channelGroup &&
    /\b(bond\d*|lacp|port-channel|etherchannel|po\d+)\b/i.test(cfg.description || '')
  ) {
    const liveUpNote = port.telemetry?.linkState === 'up'
      ? ` Porten har aktiv link (${port.telemetry.operSpeed || 'Up'} Mbps) uten å være med i LAG!`
      : '';
    findings.push({
      severity: 'warn',
      code: 'MISSING_LAG',
      title: 'Beskrivelse nevner LAG/bond uten channel-group',
      detail: `Beskrivelsen "${cfg.description}" indikerer link-aggregering, men porten mangler channel-group.${liveUpNote}`
    });
  }

  // 4b. Port-channel has Non-candidate members / Down in show tech
  if (
    kind === 'port-channel' &&
    !cfg.shutdown &&
    port.telemetry?.linkState === 'down' &&
    /non-candidate/i.test(port.telemetry?.lagSummary || '')
  ) {
    findings.push({
      severity: 'warn',
      code: 'PO_NON_CANDIDATE',
      title: `${port.name} er nede (${port.telemetry.lagSummary})`,
      detail: 'Medlemsportene har ingen aktiv link/LACP-forhandling (Non-candidate).'
    });
  }

  // 4c. Err-disabled port from show tech
  if (port.telemetry?.linkState === 'err-disabled') {
    findings.push({
      severity: 'warn',
      code: 'ERR_DISABLED',
      title: `Port i err-disabled (${port.telemetry.errDisableReason || 'ukjent årsak'})`,
      detail: 'Krever feilretting etterfulgt av shutdown / no shutdown for å gjenopprette porten.'
    });
  }

  // 4d. 100 Mbps negotiated on 1G port
  if (
    kind === 'physical' &&
    port.telemetry?.linkState === 'up' &&
    port.telemetry?.operSpeed === '100' &&
    /1G|1000/i.test(port.telemetry?.mediaType || '')
  ) {
    findings.push({
      severity: 'info',
      code: 'SPEED_100M',
      title: '100 Mbps link på 1 Gbps-port',
      detail: 'Forventet på eldre IoT-utstyr, men sjekk kabling dersom tilkoblet AP, svitsj eller PC.'
    });
  }

  // 5. LAG member referencing a Port-channel that is shut down
  if (kind === 'physical' && cfg.channelGroup && !cfg.shutdown) {
    const po = model.interfaces.find(
      p => p.meta.kind === 'port-channel' && String(p.meta.portIndex) === String(cfg.channelGroup)
    );
    if (po && po.current.shutdown) {
      findings.push({
        severity: 'warn',
        code: 'PO_SHUTDOWN',
        title: `Port-channel${cfg.channelGroup} er shutdown`,
        detail: `Fysisk medlemsport er aktiv, men hovedgrensesnittet ${po.name} står i shutdown.`
      });
    }
  }

  // 6. Access port without PortFast / BPDU Guard (when active and not LAG member)
  if (
    kind === 'physical' &&
    !cfg.shutdown &&
    !cfg.channelGroup &&
    cfg.mode === 'access' &&
    !unusedRe.test(cfg.description || '') &&
    cfg.stpEnabled &&
    !cfg.portfast &&
    cfg.bpduguard !== 'enable'
  ) {
    findings.push({
      severity: 'hint',
      code: 'ACCESS_NO_STP_EDGE',
      title: 'Access-port uten PortFast / BPDU Guard',
      detail: 'Klient- og serverporter på access-VLAN bør normalt ha PortFast + BPDU Guard.'
    });
  }

  return findings;
}

  const api = {
    parseVlanRangeString,
    formatVlanRangeString,
    wrapVlanCommandLines,
    detectDialect,
    redactSecretsInConfig,
    canonicalPortKey,
    formatBytes,
    extractShowTechData,
    createDefaultPortConfig,
    clonePortConfig,
    classifyInterfaceName,
    parseCiscoConfig,
    formatCiscoString,
    computePortDeltaLines,
    renderFullInterfaceStanza,
    buildInterfaceRangeHeaders,
    isPortModified,
    generatePasteCli,
    generateInterfaceDiffs,
    auditPort
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CiscoParser = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
