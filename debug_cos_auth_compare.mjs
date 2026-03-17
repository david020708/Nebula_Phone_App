import crypto from 'crypto';
import { buildCosAuthorization, md5Hex } from './utils/cosAuth.js';

const params = {
  secretId: 'AKIDTEST',
  secretKey: 'secret123',
  method: 'POST',
  key: 'audio/iosshouji/1772935689871_zz2820_iosshouji.wav',
  query: { uploads: '' },
  headers: {
    host: 'nebulaeu-1352755232.cos.eu-frankfurt.myqcloud.com',
    'x-cos-security-token': '67kQYOArfpeiu7JhJZr76FUDctxrLrF6rKdZlAiw7VOhP4UM6rv5e31PfrX9Tb4n_xAp5hWONXiJ-hf1gshcbLt41fmucxERsLvFRfr1jH0pdg-SauBZfsR7m61J-tNJ8h9mmXdvPdUzPsux9iG7o37YiMNDA0Hz3ghv7qv6JGGYdREzuKErEfnpphkPL5bgry6wxbaIU8ECHIK7Hcoshpf0Ee-qKkgz7UmtPoHSCzoEPisO6UXQaEMIFD4AmTJqpdTc3pzvGtcBoBkIemKZrxIOlWE'
  },
  signTime: '1772935629;1772939289'
};

function safeUrlEncode(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeCosPath(key) {
  return `/${String(key || '').split('/').map((segment) => safeUrlEncode(segment)).join('/')}`;
}

function canonicalizeQuery(query = {}) {
  const entries = Object.keys(query)
    .map((key) => ({
      key: String(key).toLowerCase(),
      value: query[key]
    }))
    .sort((left, right) => left.key.localeCompare(right.key));
  return {
    list: entries.map((entry) => entry.key).join(';'),
    string: entries.map((entry) => `${safeUrlEncode(entry.key)}=${safeUrlEncode(entry.value ?? '')}`).join('&')
  };
}

function canonicalizeHeaders(headers = {}) {
  const normalized = Object.keys(headers)
    .filter((key) => headers[key] !== undefined && headers[key] !== null && headers[key] !== '')
    .reduce((result, key) => {
      result[String(key).toLowerCase()] = String(headers[key]).trim();
      return result;
    }, {});

  const keys = Object.keys(normalized).sort();
  return {
    list: keys.join(';'),
    string: keys.map((key) => `${safeUrlEncode(key)}=${safeUrlEncode(normalized[key])}`).join('&')
  };
}

function buildExpectedAuthorization() {
  const queryInfo = canonicalizeQuery(params.query);
  const headerInfo = canonicalizeHeaders(params.headers);
  const httpString = [
    String(params.method).toLowerCase(),
    encodeCosPath(params.key),
    queryInfo.string,
    headerInfo.string,
    ''
  ].join('\n');
  const signKey = crypto.createHmac('sha1', params.secretKey).update(params.signTime).digest('hex');
  const stringToSign = `sha1\n${params.signTime}\n${crypto.createHash('sha1').update(httpString).digest('hex')}\n`;
  const signature = crypto.createHmac('sha1', signKey).update(stringToSign).digest('hex');

  return `q-sign-algorithm=sha1&q-ak=${safeUrlEncode(params.secretId)}&q-sign-time=${params.signTime}&q-key-time=${params.signTime}&q-header-list=${headerInfo.list}&q-url-param-list=${queryInfo.list}&q-signature=${signature}`;
}

const actual = buildCosAuthorization(params);
const expected = buildExpectedAuthorization();
const sample = crypto.randomBytes(1024 * 1024);
const actualMd5 = md5Hex(sample);
const expectedMd5 = crypto.createHash('md5').update(sample).digest('hex');

console.log('MATCH:', actual === expected);
console.log('ACTUAL:', actual);
console.log('EXPECTED:', expected);
console.log('MD5 MATCH:', actualMd5 === expectedMd5);
console.log('ACTUAL MD5:', actualMd5);
console.log('EXPECTED MD5:', expectedMd5);
