import api from '@/api';
import {
  buildCosAuthorization,
  buildCosObjectUrl,
  buildQueryString,
  extractXmlValue,
  md5Hex
} from '@/utils/cosAuth';

const DEFAULT_PART_SIZE = 1024 * 1024;
const HEADER_SIZE = 44;
const STS_REFRESH_WINDOW_SECONDS = 300;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function concatArrayBuffers(buffers) {
  const totalLength = buffers.reduce((sum, buffer) => sum + (buffer?.byteLength || 0), 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;

  buffers.forEach((buffer) => {
    if (!buffer || !buffer.byteLength) {
      return;
    }
    result.set(new Uint8Array(buffer), offset);
    offset += buffer.byteLength;
  });

  return result.buffer;
}

function splitArrayBuffer(buffer, splitAt) {
  const view = new Uint8Array(buffer);
  return {
    head: view.slice(0, splitAt).buffer,
    tail: view.slice(splitAt).buffer
  };
}

function buildWavHeader(dataBytes, sampleRate, channels, bitsPerSample) {
  const blockAlign = channels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const buffer = new ArrayBuffer(HEADER_SIZE);
  const view = new DataView(buffer);

  const writeAscii = (offset, value) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  return buffer;
}

function getHeaderValue(headers, headerName) {
  if (!headers || !headerName) {
    return '';
  }

  const target = String(headerName).toLowerCase();
  const matchedKey = Object.keys(headers).find((key) => String(key).toLowerCase() === target);
  return matchedKey ? headers[matchedKey] : '';
}

function normalizeEtag(value) {
  if (!value) {
    return '';
  }

  return String(value).trim().replace(/^"(.*)"$/, '$1');
}

class COSMultipartUploader {
  constructor(options = {}) {
    this.studentId = options.studentId;
    this.teacherId = options.teacherId;
    this.region = options.region || 'eu-frankfurt';
    this.bucket = options.bucket || '';
    this.fileName = options.fileName || `recording_${Date.now()}.wav`;
    this.partSize = Math.max(options.partSize || DEFAULT_PART_SIZE, DEFAULT_PART_SIZE);
    this.durationSeconds = Math.min(Math.max(options.durationSeconds || 7200, 60), 7200);
    this.timeout = options.timeout || 300000;
    this.onProgress = options.onProgress || (() => {});

    this.credentials = null;
    this.allowPrefix = '';
    this.uploadId = '';
    this.objectKey = '';
    this.fileUrl = '';
    this.isInitialized = false;
    this.isFinalized = false;
    this.fatalError = null;

    this.nextPartNumber = 2;
    this.completedParts = [];
    this.totalPcmBytes = 0;
    this.uploadedBytes = 0;
    this.receivedBytes = 0;

    this.firstPartBuffers = [];
    this.firstPartSize = 0;
    this.pendingPartBuffers = [];
    this.pendingPartSize = 0;

    this.audioParams = {
      sampleRate: 16000,
      channels: 1,
      bitsPerSample: 16
    };
  }

  async initialize() {
    if (this.isInitialized) {
      return this.getUploadStatus();
    }

    await this.refreshCredentials(true);

    this.bucket = this.bucket || this.stsBucket;
    this.objectKey = `${this.allowPrefix.replace(/\/\*$/, '')}/${Date.now()}_${this.teacherId}_${this.studentId}.wav`;
    this.fileUrl = buildCosObjectUrl(this.bucket, this.region, this.objectKey);

    const response = await this.cosRequest({
      method: 'POST',
      key: this.objectKey,
      query: { uploads: '' }
    });

    this.uploadId = extractXmlValue(response.data, 'UploadId');
    if (!this.uploadId) {
      throw new Error('初始化 COS multipart 上传失败，未返回 UploadId');
    }

    this.isInitialized = true;
    this.notifyProgress();
    return this.getUploadStatus();
  }

  async refreshCredentials(force = false) {
    const now = Math.floor(Date.now() / 1000);
    const expiresAt = this.credentials?.expiredTime || 0;
    if (!force && this.credentials && expiresAt - now > STS_REFRESH_WINDOW_SECONDS) {
      return this.credentials;
    }

    const response = await api.stsCredentials.getStsCredentials({
      region: this.region,
      teacher_id: this.teacherId,
      student_id: this.studentId,
      duration_seconds: this.durationSeconds
    });

    if (!response.success || !response.credentials) {
      throw new Error(response.message || '获取 STS 临时密钥失败');
    }

    this.credentials = response.credentials;
    this.allowPrefix = response.allow_prefix || `audio/${this.studentId}/*`;
    this.stsBucket = response.bucket || this.bucket;
    return this.credentials;
  }

  setAudioParams(params = {}) {
    this.audioParams = {
      sampleRate: params.sampleRate || this.audioParams.sampleRate,
      channels: params.channels || this.audioParams.channels,
      bitsPerSample: params.bitsPerSample || this.audioParams.bitsPerSample
    };
  }

  async appendChunk(chunk) {
    if (this.fatalError) {
      throw this.fatalError;
    }
    if (!this.isInitialized) {
      await this.initialize();
    }

    this.setAudioParams(chunk?.pcmParams || {});

    const buffers = (chunk?.frameBuffer || []).filter((buffer) => buffer && buffer.byteLength);
    if (!buffers.length) {
      return this.getUploadStatus();
    }

    const mergedBuffer = concatArrayBuffers(buffers);
    this.totalPcmBytes += mergedBuffer.byteLength;
    this.receivedBytes += mergedBuffer.byteLength;

    await this.pushAudioBuffer(mergedBuffer);
    this.notifyProgress();
    return this.getUploadStatus();
  }

  async pushAudioBuffer(buffer) {
    let remaining = buffer;

    const firstPartAudioTarget = Math.max(this.partSize - HEADER_SIZE, 0);
    if (this.firstPartSize < firstPartAudioTarget) {
      const required = firstPartAudioTarget - this.firstPartSize;
      const take = Math.min(required, remaining.byteLength);
      const split = splitArrayBuffer(remaining, take);
      if (split.head.byteLength) {
        this.firstPartBuffers.push(split.head);
        this.firstPartSize += split.head.byteLength;
      }
      remaining = split.tail;
    }

    if (!remaining.byteLength) {
      return;
    }

    this.pendingPartBuffers.push(remaining);
    this.pendingPartSize += remaining.byteLength;

    while (this.pendingPartSize >= this.partSize) {
      const uploadBuffer = this.consumePendingBytes(this.partSize);
      await this.uploadPartWithRetry(this.nextPartNumber, uploadBuffer);
      this.nextPartNumber += 1;
      this.notifyProgress();
    }
  }

  consumePendingBytes(length) {
    let remaining = length;
    const consumed = [];

    while (remaining > 0 && this.pendingPartBuffers.length) {
      const current = this.pendingPartBuffers.shift();
      if (!current) {
        continue;
      }

      if (current.byteLength <= remaining) {
        consumed.push(current);
        remaining -= current.byteLength;
        this.pendingPartSize -= current.byteLength;
      } else {
        const split = splitArrayBuffer(current, remaining);
        consumed.push(split.head);
        this.pendingPartBuffers.unshift(split.tail);
        this.pendingPartSize -= split.head.byteLength;
        remaining = 0;
      }
    }

    return concatArrayBuffers(consumed);
  }

  async uploadPartWithRetry(partNumber, buffer, retries = 3) {
    let lastError = null;
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        return await this.uploadPart(partNumber, buffer);
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          await sleep(500 * attempt);
        }
      }
    }

    this.fatalError = lastError || new Error(`上传 Part ${partNumber} 失败`);
    throw this.fatalError;
  }

  async uploadPart(partNumber, buffer) {
    await this.refreshCredentials();

    const response = await this.cosRequest({
      method: 'PUT',
      key: this.objectKey,
      query: {
        partNumber,
        uploadId: this.uploadId
      },
      headers: {
        'content-type': 'application/octet-stream'
      },
      data: buffer
    });

    const headerEtag = getHeaderValue(response.header, 'etag');
    const etag = normalizeEtag(headerEtag) || md5Hex(buffer);
    if (!etag) {
      throw new Error(`Part ${partNumber} 上传成功但未返回 ETag`);
    }

    if (!headerEtag) {
      console.warn(`Part ${partNumber} 响应头未返回 ETag，已回退为本地 MD5`, {
        etag,
        headerKeys: Object.keys(response.header || {})
      });
    }

    this.completedParts.push({
      PartNumber: partNumber,
      ETag: etag
    });
    this.uploadedBytes += buffer.byteLength;
    return etag;
  }

  async finalize() {
    if (this.fatalError) {
      throw this.fatalError;
    }
    if (!this.isInitialized) {
      throw new Error('上传器尚未初始化');
    }
    if (this.isFinalized) {
      return {
        success: true,
        fileUrl: this.fileUrl,
        key: this.objectKey,
        bucket: this.bucket,
        region: this.region
      };
    }
    if (this.totalPcmBytes <= 0) {
      throw new Error('没有可上传的音频数据');
    }

    if (this.pendingPartSize > 0) {
      const tailBuffer = this.consumePendingBytes(this.pendingPartSize);
      await this.uploadPartWithRetry(this.nextPartNumber, tailBuffer);
      this.nextPartNumber += 1;
    }

    const firstPartPayload = concatArrayBuffers([
      buildWavHeader(
        this.totalPcmBytes,
        this.audioParams.sampleRate,
        this.audioParams.channels,
        this.audioParams.bitsPerSample
      ),
      ...this.firstPartBuffers
    ]);

    await this.uploadPartWithRetry(1, firstPartPayload);

    const sortedParts = [...this.completedParts]
      .sort((left, right) => left.PartNumber - right.PartNumber)
      .map((part) => ({
        PartNumber: part.PartNumber,
        ETag: String(part.ETag).startsWith('"') ? String(part.ETag) : `"${part.ETag}"`
      }));

    const xmlBody = [
      '<CompleteMultipartUpload>',
      ...sortedParts.map((part) => `<Part><PartNumber>${part.PartNumber}</PartNumber><ETag>${part.ETag}</ETag></Part>`),
      '</CompleteMultipartUpload>'
    ].join('');

    await this.refreshCredentials();
    await this.cosRequest({
      method: 'POST',
      key: this.objectKey,
      query: { uploadId: this.uploadId },
      headers: {
        'content-type': 'application/xml'
      },
      data: xmlBody
    });

    this.isFinalized = true;
    this.uploadedBytes = this.totalPcmBytes + HEADER_SIZE;
    this.notifyProgress(true);

    return {
      success: true,
      fileUrl: this.fileUrl,
      key: this.objectKey,
      bucket: this.bucket,
      region: this.region
    };
  }

  async abort() {
    if (!this.uploadId || !this.objectKey) {
      return false;
    }

    try {
      await this.refreshCredentials();
      await this.cosRequest({
        method: 'DELETE',
        key: this.objectKey,
        query: { uploadId: this.uploadId }
      });
      return true;
    } catch (error) {
      console.warn('Abort multipart upload failed:', error);
      return false;
    }
  }

  async cosRequest({ method, key, query = {}, headers = {}, data = null }) {
    await this.refreshCredentials();

    const host = `${this.bucket}.cos.${this.region}.myqcloud.com`;
    const requestHeaders = {
      host,
      'x-cos-security-token': this.credentials.sessionToken,
      ...headers
    };
    const authorization = buildCosAuthorization({
      secretId: this.credentials.tmpSecretId,
      secretKey: this.credentials.tmpSecretKey,
      method,
      key,
      query,
      headers: requestHeaders
    });
    const queryString = buildQueryString(query);
    const url = `https://${host}/${key.split('/').map((segment) => encodeURIComponent(segment)).join('/')}${queryString ? `?${queryString}` : ''}`;

    return new Promise((resolve, reject) => {
      uni.request({
        url,
        method,
        timeout: this.timeout,
        data,
        header: {
          Authorization: authorization,
          'x-cos-security-token': this.credentials.sessionToken,
          ...(headers['content-type'] ? { 'Content-Type': headers['content-type'] } : {})
        },
        success: (response) => {
          const status = response.statusCode;
          if (status >= 200 && status < 300) {
            resolve(response);
            return;
          }

          reject(new Error(`COS 请求失败 (${status}): ${typeof response.data === 'string' ? response.data : JSON.stringify(response.data)}`));
        },
        fail: (error) => {
          reject(new Error(error.errMsg || 'COS 请求失败'));
        }
      });
    });
  }

  notifyProgress(forceComplete = false) {
    const denominator = Math.max(this.receivedBytes + (forceComplete ? HEADER_SIZE : 0), 1);
    const numerator = forceComplete ? denominator : this.uploadedBytes;
    const progress = Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)));

    this.onProgress({
      progress,
      uploadedBytes: this.uploadedBytes,
      receivedBytes: this.receivedBytes,
      totalPcmBytes: this.totalPcmBytes,
      uploadedParts: this.completedParts.length,
      objectKey: this.objectKey,
      fileUrl: this.fileUrl
    });
  }

  getUploadStatus() {
    return {
      isInitialized: this.isInitialized,
      isFinalized: this.isFinalized,
      progress: Math.max(0, Math.min(100, Math.round((this.uploadedBytes / Math.max(this.receivedBytes, 1)) * 100))),
      uploadedBytes: this.uploadedBytes,
      receivedBytes: this.receivedBytes,
      totalPcmBytes: this.totalPcmBytes,
      uploadedParts: this.completedParts.length,
      bucket: this.bucket,
      region: this.region,
      fileUrl: this.fileUrl,
      key: this.objectKey
    };
  }
}

export default COSMultipartUploader;
