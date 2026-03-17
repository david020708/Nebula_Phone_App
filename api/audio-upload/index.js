import request from '../../http/request.js';
import cosConfig from '../../cos_config.js';

function uploadAudio(payload) {
	if (!payload || !payload.base64Audio) {
		return Promise.reject({
			message: 'base64Audio为必填项',
			status: 400
		});
	}

	// 使用cos_config中的配置自动确定存储位置
	const bucketLocation = cosConfig.USE_EUROPE_BUCKET ? 'europe' : 'china';

	const params = {
		base64Audio: payload.base64Audio,
		bucketLocation: payload.bucketLocation || bucketLocation,
		studentId: payload.studentId,
		teacherId: payload.teacherId
	};

	// 为音频上传设置更长的超时时间（180秒），因为Base64编码的音频文件可能较大
	return request.post('/api/audio-upload', params, {
		timeout: 180000
	});
}

export default {
	uploadAudio
};
