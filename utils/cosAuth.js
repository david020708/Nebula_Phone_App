// COS XML API signature helpers for direct multipart uploads without SDK deps.

function safeUrlEncode(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function utf8ToBytes(input) {
  const encoded = unescape(encodeURIComponent(String(input)));
  const bytes = new Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += (`0${(bytes[i] & 0xff).toString(16)}`).slice(-2);
  }
  return hex;
}

function normalizeBytes(input) {
  if (input instanceof Uint8Array) {
    return Array.from(input);
  }
  if (input instanceof ArrayBuffer) {
    return Array.from(new Uint8Array(input));
  }
  if (Array.isArray(input)) {
    return input.slice();
  }
  return utf8ToBytes(input);
}

function bytesToWords(input) {
  const bytes = normalizeBytes(input);
  const words = [];

  for (let i = 0; i < bytes.length; i++) {
    words[i >> 2] = words[i >> 2] || 0;
    words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
  }

  words[bytes.length >> 2] = words[bytes.length >> 2] || 0;
  words[bytes.length >> 2] |= 0x80 << (24 - (bytes.length % 4) * 8);
  words[(((bytes.length + 8) >> 6) + 1) * 16 - 1] = bytes.length * 8;

  return words;
}

function wordsToBytes(words) {
  const bytes = [];
  for (let i = 0; i < words.length * 4; i++) {
    bytes.push((words[i >> 2] >>> (24 - (i % 4) * 8)) & 0xff);
  }
  return bytes;
}

function sha1Bytes(message) {
  const words = bytesToWords(message);
  const w = new Array(80);
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  for (let i = 0; i < words.length; i += 16) {
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let j = 0; j < 80; j++) {
      if (j < 16) {
        w[j] = words[i + j] || 0;
      } else {
        const n = w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16];
        w[j] = ((n << 1) | (n >>> 31)) >>> 0;
      }

      let f;
      let k;
      if (j < 20) {
        f = (b & c) | ((~b) & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }

      const temp = ((((a << 5) | (a >>> 27)) + f + e + k + w[j]) & 0xffffffff) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  return wordsToBytes([h0, h1, h2, h3, h4]);
}

function sha1(message) {
  return bytesToHex(sha1Bytes(message));
}

function hmacSha1(key, message) {
  let keyBytes = normalizeBytes(key);
  if (keyBytes.length > 64) {
    keyBytes = sha1Bytes(keyBytes);
  }

  const inner = new Array(64);
  const outer = new Array(64);

  for (let i = 0; i < 64; i++) {
    const value = keyBytes[i] || 0;
    inner[i] = value ^ 0x36;
    outer[i] = value ^ 0x5c;
  }

  const innerHash = sha1Bytes(inner.concat(normalizeBytes(message)));
  return bytesToHex(sha1Bytes(outer.concat(innerHash)));
}

const MD5_SHIFT = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];

const MD5_K = Array.from({ length: 64 }, (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000) >>> 0);

function leftRotate(value, shift) {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

function md5Bytes(message) {
  const bytes = normalizeBytes(message);
  const words = [];
  const bitLength = bytes.length * 8;

  for (let i = 0; i < bytes.length; i++) {
    words[i >> 2] = (words[i >> 2] || 0) | (bytes[i] << ((i % 4) * 8));
  }

  words[bytes.length >> 2] = (words[bytes.length >> 2] || 0) | (0x80 << ((bytes.length % 4) * 8));
  const lengthIndex = (((bytes.length + 8) >> 6) + 1) * 16;
  words[lengthIndex - 2] = bitLength >>> 0;
  words[lengthIndex - 1] = Math.floor(bitLength / 0x100000000) >>> 0;

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let i = 0; i < words.length; i += 16) {
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let round = 0; round < 64; round++) {
      let f;
      let g;

      if (round < 16) {
        f = (b & c) | ((~b) & d);
        g = round;
      } else if (round < 32) {
        f = (d & b) | ((~d) & c);
        g = (5 * round + 1) % 16;
      } else if (round < 48) {
        f = b ^ c ^ d;
        g = (3 * round + 5) % 16;
      } else {
        f = c ^ (b | (~d));
        g = (7 * round) % 16;
      }

      const temp = d;
      d = c;
      c = b;
      const sum = (a + f + MD5_K[round] + (words[i + g] || 0)) >>> 0;
      b = (b + leftRotate(sum, MD5_SHIFT[round])) >>> 0;
      a = temp;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const result = [];
  [a0, b0, c0, d0].forEach((word) => {
    result.push(word & 0xff);
    result.push((word >>> 8) & 0xff);
    result.push((word >>> 16) & 0xff);
    result.push((word >>> 24) & 0xff);
  });
  return result;
}

function md5Hex(message) {
  return bytesToHex(md5Bytes(message));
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

function encodeCosPath(key) {
  return `/${String(key || '').split('/').map((segment) => safeUrlEncode(segment)).join('/')}`;
}

function buildCosAuthorization({
  secretId,
  secretKey,
  method,
  key,
  query = {},
  headers = {},
  signTime
}) {
  const keyTime = signTime || `${Math.floor(Date.now() / 1000) - 60};${Math.floor(Date.now() / 1000) + 3600}`;
  const signKey = hmacSha1(secretKey, keyTime);
  const queryInfo = canonicalizeQuery(query);
  const headerInfo = canonicalizeHeaders(headers);
  const httpString = [
    String(method || 'GET').toLowerCase(),
    encodeCosPath(key),
    queryInfo.string,
    headerInfo.string,
    ''
  ].join('\n');
  const stringToSign = `sha1\n${keyTime}\n${sha1(httpString)}\n`;
  const signature = hmacSha1(signKey, stringToSign);

  return `q-sign-algorithm=sha1&q-ak=${safeUrlEncode(secretId)}&q-sign-time=${keyTime}&q-key-time=${keyTime}&q-header-list=${headerInfo.list}&q-url-param-list=${queryInfo.list}&q-signature=${signature}`;
}

function buildCosObjectUrl(bucket, region, key) {
  return `https://${bucket}.cos.${region}.myqcloud.com${encodeCosPath(key)}`;
}

function buildQueryString(query = {}) {
  const keys = Object.keys(query);
  if (!keys.length) {
    return '';
  }

  return keys
    .sort()
    .map((key) => `${safeUrlEncode(key)}=${safeUrlEncode(query[key] ?? '')}`)
    .join('&');
}

function extractXmlValue(xml, tagName) {
  if (!xml) {
    return '';
  }

  const pattern = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = String(xml).match(pattern);
  return match ? match[1].trim() : '';
}

export {
  buildCosAuthorization,
  buildCosObjectUrl,
  buildQueryString,
  encodeCosPath,
  extractXmlValue,
  md5Hex
};
