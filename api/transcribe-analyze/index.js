// 转录和分析API
import api from '../../http/request';

const transcribeAnalyze = {
	/**
	 * 转录和分析音频
	 * @param {Object} params 请求参数
	 * @param {string} params.recording_mode 录制模式，默认为"offline"
	 * @param {string} params.student_id 学生ID，必填
	 * @param {string} params.teacher_id 教师ID，必填
	 * @param {Object} params.MIC 麦克风音频文件URL
	 * @param {Object} [params.SYSTEM] 系统音频文件URL（可选）
	 * @param {Object} [params.JSON] JSON数据文件URL（可选）
	 * @returns {Promise} API响应
	 */
	transcribeAndAnalyze(params) {
		return api.post('/api/transcribe-and-analyze', params);
	}
};

export default transcribeAnalyze;
