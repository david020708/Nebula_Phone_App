import request from '../../http/request.js';

// 生成预签名URL
function generatePresignedUrl(payload) {
	if (!payload || !payload.student_id || !payload.teacher_id) {
		return Promise.reject({
			message: 'student_id和teacher_id为必填项',
			status: 400
		});
	}

	const params = {
		student_id: payload.student_id,
		teacher_id: payload.teacher_id,
		bucket_region: payload.bucket_region || 'eu-frankfurt',
		file_name: payload.file_name,
		file_type: payload.file_type || 'audio/webm',
		expires: payload.expires || 3600
	};

	// 使用POST方法调用后端接口
	return request.post('/api/generate-presigned-url', params);
}

export default {
	generatePresignedUrl
};