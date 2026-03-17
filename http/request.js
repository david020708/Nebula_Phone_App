const BASE_URL = 'https://jcososnvyogo.sealosbja.site';
const DEFAULT_TIMEOUT_MS = 60000; // 增加到60秒

function getAuthToken() {
	try {
		const token = uni.getStorageSync('authToken');
		if (token) return token;
		
		const session = uni.getStorageSync('nebulaSession');
		if (session && session.token) {
			return session.token;
		}
	} catch (e) {
		console.error('Failed to get auth token:', e);
	}
	return null;
}

function buildUrl(url, params) {
	if (!params) return url;
	
	const queryString = Object.keys(params)
		.filter(key => params[key] !== undefined)
		.map(key => {
			const value = params[key];
			if (Array.isArray(value)) {
				return value.map(v => `${encodeURIComponent(key)}=${encodeURIComponent(v)}`).join('&');
			}
			return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
		})
		.join('&');
	
	return queryString ? `${url}${url.indexOf('?') === -1 ? '?' : '&'}${queryString}` : url;
}

function request(config) {
	return new Promise((resolve, reject) => {
		const token = getAuthToken();
		
		const headers = {
			'Content-Type': 'application/json',
			...config.headers
		};
		
		if (token) {
			headers['Authorization'] = `Bearer ${token}`;
		}
		
		console.log('=== HTTP Request ===');
		console.log('URL:', config.baseURL ? `${config.baseURL}${config.url}` : config.url);
		console.log('Method:', config.method || 'GET');
		console.log('Headers:', JSON.stringify(headers, null, 2));
		console.log('Params:', JSON.stringify(config.params, null, 2));
		console.log('Data:', config.data ? 'Present' : 'No data');
		console.log('Timeout:', config.timeout || DEFAULT_TIMEOUT_MS);
		
		uni.request({
			url: config.baseURL ? `${config.baseURL}${config.url}` : config.url,
			method: config.method || 'GET',
			data: config.data,
			header: headers,
			timeout: config.timeout || DEFAULT_TIMEOUT_MS,
			success: (res) => {
				console.log('=== HTTP Response ===');
				console.log('Status:', res.statusCode);
				console.log('Headers:', JSON.stringify(res.header, null, 2));
				console.log('Data:', JSON.stringify(res.data, null, 2));
				
				resolve({
					data: res.data,
					statusCode: res.statusCode,
					header: res.header
				});
			},
			fail: (err) => {
				console.error('=== HTTP Request Failed ===');
				console.error('Error:', err.errMsg);
				console.error('Status Code:', err.statusCode);
				console.error('Complete Error:', JSON.stringify(err, null, 2));
				
				reject({
					message: err.errMsg || '网络错误',
					status: err.statusCode || null,
					data: null,
					config: config
				});
			}
		});
	});
}

const api = {
	get(url, params, config) {
		return request({
			baseURL: BASE_URL,
			url: buildUrl(url, params),
			method: 'GET',
			...config
		}).then(response => response.data);
	},
	
	delete(url, params, config) {
		return request({
			baseURL: BASE_URL,
			url: buildUrl(url, params),
			method: 'DELETE',
			...config
		}).then(response => response.data);
	},
	
	post(url, data, config) {
		return request({
			baseURL: BASE_URL,
			url: buildUrl(url, config?.params),
			method: 'POST',
			data: data,
			...config
		}).then(response => response.data);
	},
	
	put(url, data, config) {
		return request({
			baseURL: BASE_URL,
			url: buildUrl(url, config?.params),
			method: 'PUT',
			data: data,
			...config
		}).then(response => response.data);
	},
	
	patch(url, data, config) {
		return request({
			baseURL: BASE_URL,
			url: buildUrl(url, config?.params),
			method: 'PATCH',
			data: data,
			...config
		}).then(response => response.data);
	}
};

export default api;
