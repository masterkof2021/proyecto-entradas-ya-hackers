import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTenableConfig } from './tenable-config.mjs';

const config = { TENABLE_API_TOKEN: 'dummy-not-a-credential', TENABLE_API_URL: 'https://app.tenable.com/' };

test('preflight no expone el token ni afirma autenticar o iniciar un escaneo', () => {
  const result = validateTenableConfig(config);
  assert.equal(result.configurationValid, true);
  assert.equal(result.authenticationVerified, false);
  assert.equal(result.scanStarted, false);
  assert.equal(JSON.stringify(result).includes(config.TENABLE_API_TOKEN), false);
});

test('bloquea configuracion ausente y destinos que podrian recibir el token indebidamente', () => {
  const userInfoUrl = new URL(config.TENABLE_API_URL);
  userInfoUrl.username = 'fixture';
  userInfoUrl.password = 'fixture';
  for (const token of [undefined, '', '   ']) {
    assert.throws(() => validateTenableConfig({ ...config, TENABLE_API_TOKEN: token }), /Falta TENABLE_API_TOKEN/);
  }
  for (const url of [undefined, '', 'http://app.tenable.com/', 'https://tenable.com.evil.example/',
    'https://eviltenable.com/', userInfoUrl.href, 'https://app.tenable.com:8443/',
    'https://app.tenable.com/api', 'https://app.tenable.com/?key=value', 'https://app.tenable.com/#token']) {
    assert.throws(() => validateTenableConfig({ ...config, TENABLE_API_URL: url }), /TENABLE_API_URL/);
  }
});
