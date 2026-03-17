import request from '../../http/request.js';

/**
 * 初始化分块上传
 * @param {Object} payload - 初始化参数
 * @param {string} payload.uniqueId - 唯一标识符
 * @param {string} payload.teacherId - 老师ID
 * @param {string} payload.studentId - 学生ID
 * @returns {Promise} - 初始化结果
 */
function initUpload(payload) {
    if (!payload || !payload.uniqueId || !payload.teacherId || !payload.studentId) {
        return Promise.reject({
            message: 'uniqueId、teacherId、studentId为必填项',
            status: 400
        });
    }

    const params = {
        uniqueId: payload.uniqueId,
        teacherId: payload.teacherId,
        studentId: payload.studentId
    };

    return request.put('/api/upload-chunks', null, {
        params: params,
        timeout: 60000
    });
}

/**
 * 上传单个分块
 * @param {Object} payload - 分块上传参数
 * @param {string} payload.baseFileName - 基础文件名
 * @param {number} payload.chunkNumber - 分块序号（从0开始）
 * @param {number} payload.chunkSize - 分块大小（字节）
 * @param {Blob} payload.chunk - 分块数据
 * @param {boolean} payload.isLastChunk - 是否为最后一个分块
 * @returns {Promise} - 分块上传结果
 */
function uploadChunk(payload) {
    if (!payload || !payload.baseFileName || payload.chunkNumber === undefined || !payload.chunkSize || !payload.chunk) {
        return Promise.reject({
            message: 'baseFileName、chunkNumber、chunkSize、chunk为必填项',
            status: 400
        });
    }

    const params = {
        baseFileName: payload.baseFileName,
        chunkNumber: payload.chunkNumber,
        chunkSize: payload.chunkSize,
        isLastChunk: payload.isLastChunk !== undefined ? payload.isLastChunk : false
    };

    // 对于二进制数据，需要设置正确的Content-Type
    return request.put('/api/upload-chunks', payload.chunk, {
        params: params,
        headers: {
            'Content-Type': 'application/octet-stream'
        },
        timeout: 120000 // 分块上传可能需要更长时间
    });
}

export default {
    initUpload,
    uploadChunk
};
