#!/usr/bin/env node

/**
 * 使用 STS 临时密钥直接上传模拟音频到 COS（multipart）
 *
 * 用法：
 *   NEBULA_AUTH_TOKEN=... \
 *   NEBULA_TEACHER_ID=T001 \
 *   NEBULA_STUDENT_ID=S001 \
 *   node test_sts_direct_cos_upload.js
 */

const https = require('https');
const http = require('http');
const crypto = require('crypto');

const CONFIG = {
    baseURL: process.env.NEBULA_BASE_URL || 'https://jcososnvyogo.sealosbja.site',
    authToken: process.env.NEBULA_AUTH_TOKEN || '',
    teacherId: process.env.NEBULA_TEACHER_ID || 'test_teacher_001',
    studentId: process.env.NEBULA_STUDENT_ID || 'test_student_001',
    region: process.env.NEBULA_REGION || 'eu-frankfurt',
    durationSeconds: Number(process.env.NEBULA_DURATION_SECONDS || 7200),
    partSize: 1024 * 1024,
    totalSizeMb: Number(process.env.NEBULA_TEST_MB || 3)
};

function safeUrlEncode(value) {
    return encodeURIComponent(String(value))
        .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeCosPath(key) {
    return `/${String(key || '').split('/').map((segment) => safeUrlEncode(segment)).join('/')}`;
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
    const match = String(xml || '').match(new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
    return match ? match[1].trim() : '';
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

function buildCosAuthorization({ secretId, secretKey, method, key, query = {}, headers = {} }) {
    const signTime = `${Math.floor(Date.now() / 1000) - 60};${Math.floor(Date.now() / 1000) + 3600}`;
    const queryInfo = canonicalizeQuery(query);
    const headerInfo = canonicalizeHeaders(headers);
    const httpString = [
        String(method || 'GET').toLowerCase(),
        encodeCosPath(key),
        queryInfo.string,
        headerInfo.string,
        ''
    ].join('\n');

    const signKey = crypto.createHmac('sha1', secretKey).update(signTime).digest('hex');
    const stringToSign = `sha1\n${signTime}\n${crypto.createHash('sha1').update(httpString).digest('hex')}\n`;
    const signature = crypto.createHmac('sha1', signKey).update(stringToSign).digest('hex');

    return `q-sign-algorithm=sha1&q-ak=${safeUrlEncode(secretId)}&q-sign-time=${signTime}&q-key-time=${signTime}&q-header-list=${headerInfo.list}&q-url-param-list=${queryInfo.list}&q-signature=${signature}`;
}

function request(urlString, { method = 'GET', headers = {}, body = null } = {}) {
    return new Promise((resolve, reject) => {
        const url = new URL(urlString);
        const lib = url.protocol === 'https:' ? https : http;
        const options = {
            protocol: url.protocol,
            hostname: url.hostname,
            port: url.port || (url.protocol === 'https:' ? 443 : 80),
            path: url.pathname + url.search,
            method,
            headers
        };

        const req = lib.request(options, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: Buffer.concat(chunks)
                });
            });
        });

        req.on('error', reject);

        if (body) {
            req.write(body);
        }

        req.end();
    });
}

function buildWavHeader(dataBytes, sampleRate = 16000, channels = 1, bitsPerSample = 16) {
    const blockAlign = channels * (bitsPerSample / 8);
    const byteRate = sampleRate * blockAlign;
    const buffer = Buffer.alloc(44);

    buffer.write('RIFF', 0);
    buffer.writeUInt32LE(36 + dataBytes, 4);
    buffer.write('WAVE', 8);
    buffer.write('fmt ', 12);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(channels, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(byteRate, 28);
    buffer.writeUInt16LE(blockAlign, 32);
    buffer.writeUInt16LE(bitsPerSample, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(dataBytes, 40);

    return buffer;
}

function generatePcmBuffer(sizeBytes) {
    return crypto.randomBytes(sizeBytes);
}

function normalizeEtag(value) {
    return String(value || '').trim().replace(/^"(.*)"$/, '$1');
}

async function getStsCredentials() {
    const payload = JSON.stringify({
        region: CONFIG.region,
        teacher_id: CONFIG.teacherId,
        student_id: CONFIG.studentId,
        duration_seconds: CONFIG.durationSeconds
    });

    const headers = {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
    };

    if (CONFIG.authToken) {
        headers['Authorization'] = `Bearer ${CONFIG.authToken}`;
    }

    const response = await request(`${CONFIG.baseURL}/api/get-sts-credentials`, {
        method: 'POST',
        headers,
        body: payload
    });

    const data = JSON.parse(response.body.toString('utf8'));
    if (response.statusCode !== 200 || !data.success || !data.credentials) {
        throw new Error(`获取 STS 失败: ${response.body.toString('utf8')}`);
    }

    return data;
}

async function cosRequest({ bucket, region, key, credentials, method, query = {}, headers = {}, body = null }) {
    const host = `${bucket}.cos.${region}.myqcloud.com`;
    const authorization = buildCosAuthorization({
        secretId: credentials.tmpSecretId,
        secretKey: credentials.tmpSecretKey,
        method,
        key,
        query,
        headers: {
            host,
            'x-cos-security-token': credentials.sessionToken,
            ...headers
        }
    });

    const queryString = buildQueryString(query);
    const url = `https://${host}${encodeCosPath(key)}${queryString ? `?${queryString}` : ''}`;

    return request(url, {
        method,
        headers: {
            'Authorization': authorization,
            'x-cos-security-token': credentials.sessionToken,
            ...(headers['content-type'] ? { 'Content-Type': headers['content-type'] } : {}),
            ...(body ? { 'Content-Length': body.length } : {})
        },
        body
    });
}

async function run() {
    console.log('\n=== STS 直传 COS multipart 测试 ===');
    console.log('服务器:', CONFIG.baseURL);
    console.log('教师:', CONFIG.teacherId);
    console.log('学生:', CONFIG.studentId);
    console.log('区域:', CONFIG.region);

    const sts = await getStsCredentials();
    const allowPrefix = (sts.allow_prefix || `audio/${CONFIG.studentId}/*`).replace(/\/\*$/, '');
    const key = `${allowPrefix}/${Date.now()}_direct_test.wav`;

    console.log('Bucket:', sts.bucket);
    console.log('上传 Key:', key);

    const initResponse = await cosRequest({
        bucket: sts.bucket,
        region: sts.region,
        key,
        credentials: sts.credentials,
        method: 'POST',
        query: { uploads: '' }
    });

    if (initResponse.statusCode < 200 || initResponse.statusCode >= 300) {
        throw new Error(`初始化 multipart 失败: ${initResponse.body.toString('utf8')}`);
    }

    const uploadId = extractXmlValue(initResponse.body.toString('utf8'), 'UploadId');
    if (!uploadId) {
        throw new Error(`未获取到 UploadId: ${initResponse.body.toString('utf8')}`);
    }

    console.log('UploadId:', uploadId);

    const totalPcmBytes = CONFIG.totalSizeMb * 1024 * 1024;
    const pcm = generatePcmBuffer(totalPcmBytes);
    const firstPartAudioSize = CONFIG.partSize - 44;
    const firstAudio = pcm.subarray(0, firstPartAudioSize);
    const remaining = pcm.subarray(firstPartAudioSize);
    const parts = [];

    let partNumber = 2;
    for (let offset = 0; offset < remaining.length; offset += CONFIG.partSize) {
        const chunk = remaining.subarray(offset, offset + CONFIG.partSize);
        const uploadResponse = await cosRequest({
            bucket: sts.bucket,
            region: sts.region,
            key,
            credentials: sts.credentials,
            method: 'PUT',
            query: { partNumber, uploadId },
            headers: { 'content-type': 'application/octet-stream' },
            body: chunk
        });

        if (uploadResponse.statusCode < 200 || uploadResponse.statusCode >= 300) {
            throw new Error(`上传 part ${partNumber} 失败: ${uploadResponse.body.toString('utf8')}`);
        }

        parts.push({
            PartNumber: partNumber,
            ETag: uploadResponse.headers.etag
        });

        const expectedEtag = crypto.createHash('md5').update(chunk).digest('hex');
        console.log(`   ETag校验: ${normalizeEtag(uploadResponse.headers.etag) === expectedEtag ? 'match' : 'mismatch'}`);
        console.log(`✅ Part ${partNumber} 上传成功: ${chunk.length} bytes`);
        partNumber += 1;
    }

    const firstPart = Buffer.concat([buildWavHeader(totalPcmBytes), firstAudio]);
    const firstResponse = await cosRequest({
        bucket: sts.bucket,
        region: sts.region,
        key,
        credentials: sts.credentials,
        method: 'PUT',
        query: { partNumber: 1, uploadId },
        headers: { 'content-type': 'application/octet-stream' },
        body: firstPart
    });

    if (firstResponse.statusCode < 200 || firstResponse.statusCode >= 300) {
        throw new Error(`上传 part 1 失败: ${firstResponse.body.toString('utf8')}`);
    }

    parts.push({
        PartNumber: 1,
        ETag: firstResponse.headers.etag
    });

    const expectedFirstEtag = crypto.createHash('md5').update(firstPart).digest('hex');
    console.log(`   Part 1 ETag校验: ${normalizeEtag(firstResponse.headers.etag) === expectedFirstEtag ? 'match' : 'mismatch'}`);

    const completeXml = [
        '<CompleteMultipartUpload>',
        ...parts
            .sort((left, right) => left.PartNumber - right.PartNumber)
            .map((part) => `<Part><PartNumber>${part.PartNumber}</PartNumber><ETag>${String(part.ETag).startsWith('"') ? part.ETag : `"${part.ETag}"`}</ETag></Part>`),
        '</CompleteMultipartUpload>'
    ].join('');

    const completeResponse = await cosRequest({
        bucket: sts.bucket,
        region: sts.region,
        key,
        credentials: sts.credentials,
        method: 'POST',
        query: { uploadId },
        headers: { 'content-type': 'application/xml' },
        body: Buffer.from(completeXml)
    });

    if (completeResponse.statusCode < 200 || completeResponse.statusCode >= 300) {
        throw new Error(`完成 multipart 失败: ${completeResponse.body.toString('utf8')}`);
    }

    const fileUrl = `https://${sts.bucket}.cos.${sts.region}.myqcloud.com${encodeCosPath(key)}`;
    console.log('\n✅ 直传测试成功');
    console.log('文件 URL:', fileUrl);
}

run().catch((error) => {
    console.error('\n❌ 测试失败:', error.message);
    process.exitCode = 1;
});
