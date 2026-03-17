import request from '../http/request.js';

/**
 * 初始化音频分片上传任务
 * @param {Object} payload - 初始化参数
 * @param {string} payload.studentId - 学生ID
 * @param {string} payload.teacherId - 教师ID
 * @param {string} payload.cosRegion - 腾讯COS区域
 * @returns {Promise} - 初始化结果
 */
function initAudioUpload(payload) {
    if (!payload || !payload.studentId || !payload.teacherId || !payload.cosRegion) {
        return Promise.reject({
            message: 'studentId、teacherId、cosRegion为必填项',
            status: 400
        });
    }

    const params = {
        studentId: payload.studentId,
        teacherId: payload.teacherId,
        cosRegion: payload.cosRegion
    };

    return request.post('/api/audio-part', null, {
        params: params,
        timeout: 60000
    });
}

/**
 * 上传音频分片
 * @param {Object} payload - 分片上传参数
 * @param {Blob} payload.chunk - 分片数据
 * @param {string} payload.taskId - 任务ID
 * @param {string} payload.taskName - 任务名称
 * @param {number} payload.chunkNumber - 分片编号
 * @param {boolean} payload.isLastChunk - 是否为最后一个分片
 * @param {number} payload.totalChunks - 总分片数
 * @returns {Promise} - 分片上传结果
 */
function uploadAudioChunk(payload) {
    if (!payload || !payload.chunk || !payload.taskId || !payload.taskName || payload.chunkNumber === undefined) {
        return Promise.reject({
            message: 'chunk、taskId、taskName、chunkNumber为必填项',
            status: 400
        });
    }

    const params = {
        taskId: payload.taskId,
        taskName: payload.taskName,
        chunkNumber: payload.chunkNumber,
        isLastChunk: payload.isLastChunk === true, // 确保是布尔值，默认false
        totalChunks: payload.totalChunks // 总分片数，可选参数
    };

    return request.post('/api/audio-part', payload.chunk, {
        params: params,
        headers: {
            'Content-Type': 'application/octet-stream'
        },
        timeout: 120000
    });
}

export default {
    initAudioUpload,
    uploadAudioChunk
};
