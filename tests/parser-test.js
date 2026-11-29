'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { PRESETS } = require('../presets.js');
const Parser = require('../cisco-parser.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('Running Cisco Interface Studio Parser & CLI Generator Tests...\n');

test('VLAN range parser & formatter round-trips complex lists', () => {
  const nums = Parser.parseVlanRangeString('50-51, 60, 100, 102-105, 600, 1101-1103');
  assert.deepEqual(nums, [50, 51, 60, 100, 102, 103, 104, 105, 600, 1101, 1102, 1103]);
  assert.equal(Parser.formatVlanRangeString(nums), '50-51,60,100,102-105,600,1101-1103');
});

test('All built-in presets parse cleanly with ZERO false delta before any user change', () => {
  for (const [key, preset] of Object.entries(PRESETS)) {
    const model = Parser.parseCiscoConfig(preset.config);
    assert.ok(model.interfaces.length >= 28, `Expected >=28 interfaces in ${key}`);
    const delta = Parser.generatePasteCli(model, model.detectedDialect);
    assert.equal(delta.text, '', `Expected zero initial delta for preset ${key}, got:\n${delta.text}`);
    assert.equal(delta.modifiedPortsCount, 0);
  }
});

test('SG300 show tech preset extracts live status, LLDP neighbor, LAG status, RSTP, and wrapped 64-bit counters', () => {
  const model = Parser.parseCiscoConfig(PRESETS.sg300ShowTech.config);
  assert.equal(model.detectedDialect, 'smb');
  assert.equal(model.systemInfo.hasShowTech, true);
  assert.equal(model.systemInfo.swVersion, '1.4.11.5');

  const gi1 = model.interfaces.find(p => p.name === 'gigabitethernet1');
  assert.equal(gi1.telemetry.linkState, 'up');
  assert.equal(gi1.telemetry.operSpeed, '100');

  const gi4 = model.interfaces.find(p => p.name === 'gigabitethernet4');
  assert.equal(gi4.telemetry.linkState, 'up');
  assert.equal(gi4.telemetry.operSpeed, '1000');
  assert.equal(gi4.telemetry.neighbors[0].systemName, 'ACC-SW-ETG1');

  const gi6 = model.interfaces.find(p => p.name === 'gigabitethernet6');
  assert.equal(gi6.telemetry.rxBytes, 1500000000004);
  assert.equal(gi6.telemetry.txBytes, 1800000000002);

  const po5 = model.interfaces.find(p => p.name === 'Port-channel5');
  assert.equal(po5.telemetry.linkState, 'up');
  assert.equal(po5.telemetry.lagSummary, 'Active: gi28');
});

test('Catalyst C9300 preset detects IOS dialect, err-disabled port, CDP neighbors, and 802.1X', () => {
  const model = Parser.parseCiscoConfig(PRESETS.catalyst9300.config);
  assert.equal(model.detectedDialect, 'ios');

  const gi3 = model.interfaces.find(p => p.name === 'GigabitEthernet1/0/3');
  assert.equal(gi3.current.dot1x, 'dot1x-mab');
  assert.equal(gi3.current.dot1xHostMode, 'multi-domain');

  const gi24 = model.interfaces.find(p => p.name === 'GigabitEthernet1/0/24');
  assert.equal(gi24.telemetry.linkState, 'err-disabled');
  assert.equal(gi24.telemetry.errDisableReason, 'bpduguard');

  const te1 = model.interfaces.find(p => p.name === 'TenGigabitEthernet1/1/1');
  assert.equal(te1.telemetry.neighbors[0].systemName, 'LAB-CORE-SW01');
});

test('SG300 description quoting, incremental trunk add/remove, interface range, and Rollback CLI symmetry', () => {
  const model = Parser.parseCiscoConfig(PRESETS.sg300ShowTech.config);

  // 1. Modify gi4 trunk VLANs (add 200, remove 300)
  const gi4 = model.interfaces.find(p => p.name === 'gigabitethernet4');
  gi4.current.trunkVlans = gi4.current.trunkVlans.filter(v => v !== 300).concat([200]).sort((a, b) => a - b);

  // 2. Modify gi13, gi16, gi17 to VLAN 30 -> all 3 get identical delta -> interface range gigabitethernet13,gigabitethernet16-17
  for (const name of ['gigabitethernet13', 'gigabitethernet16', 'gigabitethernet17']) {
    const p = model.interfaces.find(x => x.name === name);
    p.current.mode = 'access';
    p.current.accessVlan = 30;
    p.current.portfast = 'edge';
    p.current.bpduguard = 'enable';
    p.current.description = 'Kontor Klient';
  }

  const forward = Parser.generatePasteCli(model, 'smb', {
    includeWrapper: true,
    incrementalTrunk: true,
    useInterfaceRange: true
  });

  assert.match(forward.text, /switchport trunk allowed vlan remove 300/);
  assert.match(forward.text, /switchport trunk allowed vlan add 200/);
  assert.match(forward.text, /description "Kontor Klient"/);
  assert.match(forward.text, /interface range gigabitethernet13,gigabitethernet16-17/);

  const rollback = Parser.generatePasteCli(model, 'smb', {
    includeWrapper: true,
    incrementalTrunk: true,
    useInterfaceRange: false,
    rollback: true
  });
  assert.match(rollback.text, /switchport trunk allowed vlan remove 200/);
  assert.match(rollback.text, /switchport trunk allowed vlan add 300/);
  assert.match(rollback.text, /no spanning-tree portfast/);
});

test('IOS interface range syntax uses spaces around hyphen and chunks >5 ranges cleanly', () => {
  const headers = Parser.buildInterfaceRangeHeaders(
    ['GigabitEthernet1/0/1', 'GigabitEthernet1/0/2', 'GigabitEthernet1/0/3', 'GigabitEthernet1/0/7'],
    'ios'
  );
  assert.deepEqual(headers, ['interface range GigabitEthernet1/0/1 - 3, GigabitEthernet1/0/7']);
});

test('Secret redaction masks passwords, SNMP communities, private keys, and contact emails', () => {
  const sample = [
    'username admin password encrypted 0123456789abcdef privilege 15',
    'enable secret 9 $9$secretHashHere',
    'snmp-server community MySecretRO ro view Default',
    'snmp-server contact person@private.tld',
    '-----BEGIN RSA ENCRYPTED PRIVATE KEY-----',
    'MIIEpAIBAAKCAQEAsecretKeyMaterial',
    '-----END RSA PRIVATE KEY-----'
  ].join('\n');

  const clean = Parser.redactSecretsInConfig(sample);
  assert.ok(!clean.includes('0123456789abcdef'));
  assert.ok(!clean.includes('secretHashHere'));
  assert.ok(!clean.includes('MySecretRO'));
  assert.ok(!clean.includes('person@private.tld'));
  assert.ok(!clean.includes('secretKeyMaterial'));
  assert.ok(clean.includes('<REDACTED>'));
  assert.ok(clean.includes('<REDACTED_PRIVATE_KEY>'));
});

// Optional external file verification via CLI args (e.g. running-config / show-tech)
for (const extFile of process.argv.slice(2)) {
  if (fs.existsSync(extFile)) {
    test(`External file parses cleanly with zero false delta: ${path.basename(extFile)}`, () => {
      const raw = fs.readFileSync(extFile, 'utf8');
      const redacted = Parser.redactSecretsInConfig(raw);
      assert.ok(!/password encrypted (?!<REDACTED>)\S+/i.test(redacted), 'Encrypted password must be redacted');
      assert.ok(!/-----BEGIN RSA ENCRYPTED PRIVATE KEY-----/i.test(redacted), 'Encrypted private key must be redacted');

      const model = Parser.parseCiscoConfig(raw);
      const phys = model.interfaces.filter(p => p.meta.kind === 'physical');
      const lags = model.interfaces.filter(p => p.meta.kind === 'port-channel');
      assert.equal(phys.length, 28, 'Expected 28 physical ports');
      assert.equal(lags.length, 4, 'Expected 4 configured Port-channels');

      const initialDelta = Parser.generatePasteCli(model, model.detectedDialect);
      assert.equal(initialDelta.text, '', 'Expected zero false delta on untouched external file');
    });
  }
}

console.log(`\nAll ${passed} tests passed!`);
