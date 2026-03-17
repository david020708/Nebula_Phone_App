import request from '../http/request.js';
import cosConfig from '../cos_config.js';

/**
 * 获取腾讯云COS临时密钥
 * @param {Object} payload - 请求参数
 * @param {string} payload.region - 区域: "eu-frankfurt" 或 "ap-guangzhou"
 * @param {string} payload.student_id - 学生ID (用于限制上传路径)
 * @param {string} payload.teacher_id - 老师ID (后端API实际要求的必填项)
 * @param {number} [payload.duration_seconds=1800] - 可选，临时密钥有效期，默认1800秒(30分钟)
 * @returns {Promise} - 临时密钥生成结果
 */
function getStsCredentials(payload) {
    // 参数验证
    if (!payload || !payload.region || !payload.student_id || !payload.teacher_id) {
        return Promise.reject({
            message: 'region、student_id和teacher_id为必填项',
            status: 400
        });
    }
    
    // 验证region是否有效
    const validRegions = ['eu-frankfurt', 'ap-guangzhou'];
    if (!validRegions.includes(payload.region)) {
        return Promise.reject({
            message: `不支持的区域，支持的区域有: ${validRegions.join(', ')}`,
            status: 400
        });
    }
    
    // 验证student_id格式（简单验证，至少3个字符）
    if (payload.student_id.length < 3) {
        return Promise.reject({
            message: 'student_id格式不正确，至少需要3个字符',
            status: 400
        });
    }
    
    // 验证有效期范围（1分钟到2小时之间）
    if (payload.duration_seconds) {
        if (payload.duration_seconds < 60 || payload.duration_seconds > 7200) {
            return Promise.reject({
                message: 'duration_seconds必须在60秒到7200秒之间',
                status: 400
            });
        }
    }
    
    // 构建请求参数
    const requestParams = {
        region: payload.region,
        student_id: payload.student_id,
        teacher_id: payload.teacher_id, // 后端API实际要求的参数
        duration_seconds: payload.duration_seconds || 1800
    };
    
    // 调用API获取临时密钥
    return request.post('/api/get-sts-credentials', requestParams, {
        timeout: 30000
    });
}

export default {
    getStsCredentials
};
