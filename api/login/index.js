import request from '../../http/request.js';

function login(payload) {
	if (!payload || !payload.username || !payload.password) {
		return Promise.reject({
			message: '用户名与密码为必填项',
			status: 400
		});
	}
	return request.post('/nodejs/api/auth/login', {
		username: payload.username,
		password: payload.password
	});
}

export default {
	login
};
