import request from '../../http/request.js';

// 获取预签名URL
function getPresignedUrl(payload) {
  if (!payload || !payload.fileName) {
    return Promise.reject({
      message: 'fileName为必填项',
      status: 400
    });
  }

  const params = {
    fileName: payload.fileName,
    fileType: payload.fileType || 'audio/webm',
    studentId: payload.studentId || 'unknown',
    teacherId: payload.teacherId || 'unknown',
    bucketLocation: payload.bucketLocation || 'europe'
  };

  return request.post('/api/cos-presigned-url', params);
}

export default {
  getPresignedUrl
};
