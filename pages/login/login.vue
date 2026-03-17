<template>
	<view class="container">
		<view v-if="message.text" :class="['toast', message.type]">
			<text class="toast-icon">{{ message.type === 'success' ? '✓' : '✕' }}</text>
			<text class="toast-text">{{ message.text }}</text>
		</view>
		
		<view class="login-form" :style="{ transform: 'translateY(' + floatingOffset + 'px)' }">
			<h1 class="app-title">Nebula</h1>
			<h2 class="login-title">登陆</h2>
			
			<view class="form">
				<view class="input-group">
					<input 
						v-model="formData.username"
						type="text" 
						id="username" 
						name="username" 
						placeholder="用户名" 
						required
						@blur="onUsernameBlur"
						@input="onUsernameInput"
						@focus="onInputFocus"
						:class="{ 'error-input': usernameError }"
					/>
				</view>
				
				<view class="input-group">
					<input 
						v-model="formData.password"
						type="password" 
						id="password" 
						name="password" 
						placeholder="密码" 
						required
						@blur="onPasswordBlur"
						@input="onPasswordInput"
						@focus="onInputFocus"
						:class="{ 'error-input': passwordError }"
					/>
				</view>
				
				<button class="login-button" :disabled="isLoading" @click="handleLogin">
					登陆
				</button>
			</view>
			
			<view class="form-footer">
				<text class="forgot-password">忘记密码？</text>
			</view>
		</view>
	</view>
</template>

<script>
import loginApi from '../../api/login/index.js'

export default {
	data() {
		return {
			formData: {
				username: '',
				password: ''
			},
			isLoading: false,
			message: {
				text: '',
				type: 'error'
			},
			usernameError: false,
			passwordError: false,
			animationId: null,
			isFloating: true,
			floatingOffset: 0
		}
	},
	
	onLoad() {
		this.clearExistingSession()
		this.startFloatingAnimation()
	},
	
	onUnload() {
		if (this.animationId) {
			cancelAnimationFrame(this.animationId)
		}
	},
	
	methods: {
		clearExistingSession() {
			try {
				uni.removeStorageSync('nebulaSession')
				uni.removeStorageSync('authToken')
				console.log('Previous session cleared - forcing fresh login')
			} catch (e) {
				console.error('Failed to clear session:', e)
			}
		},
		
		validateUsername() {
			if (this.formData.username.trim().length < 3) {
				this.usernameError = true
				this.formData.username = ''
			} else {
				this.usernameError = false
			}
		},
		
		validatePassword() {
			if (this.formData.password.trim().length < 6) {
				this.passwordError = true
				this.formData.password = ''
			} else {
				this.passwordError = false
			}
		},
		
		onUsernameBlur() {
			this.validateUsername()
			this.onInputBlur()
		},
		
		onPasswordBlur() {
			this.validatePassword()
			this.onInputBlur()
		},
		
		onUsernameInput() {
			this.usernameError = false
			if (this.message.type === 'error') {
				this.message.text = ''
			}
		},
		
		onPasswordInput() {
			this.passwordError = false
			if (this.message.type === 'error') {
				this.message.text = ''
			}
		},
		
		async handleLogin() {
			const username = this.formData.username.trim()
			const password = this.formData.password.trim()
			
			console.log('🔐 ========== LOGIN START ==========')
			console.log('🔐 Login form submitted')
			console.log('   Timestamp:', new Date().toISOString())
			console.log('   Username:', username)
			console.log('   Password length:', password.length)
			console.log('   window.electronAPI exists:', typeof window !== 'undefined' && !!(window.electronAPI))
			console.log('   window.electronAPI.setCOSCredentials exists:', typeof window !== 'undefined' && !!((window.electronAPI) && (window.electronAPI).setCOSCredentials))
			
			if (!username || !password) {
				this.showError('请输入用户名和密码')
				return
			}
			
			if (username.length < 3) {
				this.showError('用户名至少需要3个字符')
				return
			}
			
			if (password.length < 6) {
				this.showError('密码至少需要6个字符')
				return
			}
			
			this.setLoading(true)
			
			try {
				console.log('📡 Calling login API...')
				
				const response = await loginApi.login({
					username: username,
					password: password
				})
				
				console.log('📡 ========== API RESPONSE RECEIVED ==========')
				console.log('📡 API response received')
				console.log('   Response type:', typeof response)
				console.log('   Response is null/undefined:', response === null || response === undefined)
				if (response) {
					console.log('   Response keys:', Object.keys(response))
					console.log('   Response success:', response.success)
					console.log('   Response has teacher:', !!response.teacher)
					console.log('   Response has env_content:', !!response.env_content)
					console.log('   Response has TENCENT_SECRET_ID:', !!response.TENCENT_SECRET_ID)
					console.log('   Response has TENCENT_SECRET_KEY:', !!response.TENCENT_SECRET_KEY)
					try {
						const responseStr = JSON.stringify(response, null, 2)
						console.log('   Full response (first 2000 chars):', responseStr.substring(0, 2000))
						if (responseStr.length > 2000) {
							console.log('   ... (truncated, total length:', responseStr.length, 'chars)')
						}
					} catch (e) {
						console.error('   Failed to stringify response:', e)
					}
				} else {
					console.error('   ❌ Response is null or undefined!')
				}
				
				if (response.success) {
					this.showSuccess('登陆成功！正在跳转...')
					
					const token = response.teacher?.sessionToken || null
					this.storeUserSession(username, token)
					
					console.log('🔍 Checking for COS credentials in login response...')
					console.log('   response.env_content exists:', !!response.env_content)
					console.log('   response.TENCENT_SECRET_ID exists:', !!response.TENCENT_SECRET_ID)
					console.log('   response.TENCENT_SECRET_KEY exists:', !!response.TENCENT_SECRET_KEY)
					
					if (response.env_content || (response.TENCENT_SECRET_ID && response.TENCENT_SECRET_KEY)) {
						this.handleCOSCredentials(response)
					}
					
					console.log('🔐 ========== LOGIN SUCCESS, REDIRECTING ==========')
					setTimeout(() => {
						this.redirectToMainApp()
					}, 1500)
				} else {
					this.showError(response.message || '用户名或密码错误')
				}
			} catch (error) {
				console.error('Login error:', error)
				const errorMessage = error?.message || error?.data?.message || '网络错误，请稍后重试'
				this.showError(errorMessage)
			} finally {
				this.setLoading(false)
			}
		},
		
		handleCOSCredentials(response) {
			let cosCredentials = null
			
			if (response.env_content) {
				try {
					console.log('   Found env_content, parsing...')
					console.log('   env_content type:', typeof response.env_content)
					
					let envData = response.env_content
					
					if (typeof response.env_content === 'string') {
						console.log('   Parsing env_content as environment variable string...')
						
						const lines = envData.split('\n')
						envData = {}
						
						for (const line of lines) {
							const trimmedLine = line.trim()
							
							if (trimmedLine && !trimmedLine.startsWith('#') && trimmedLine.includes('=')) {
								const [key, ...valueParts] = trimmedLine.split('=')
								const value = valueParts.join('=').trim()
								envData[key.trim()] = value
							}
						}
						
						console.log('   Parsed env_content keys:', Object.keys(envData))
						console.log('   TENCENT_SECRET_ID found:', !!envData.TENCENT_SECRET_ID)
						console.log('   TENCENT_SECRET_KEY found:', !!envData.TENCENT_SECRET_KEY)
					} else {
						envData = response.env_content
					}
					
					if (envData.TENCENT_SECRET_ID && envData.TENCENT_SECRET_KEY) {
						cosCredentials = {
							secretId: envData.TENCENT_SECRET_ID,
							secretKey: envData.TENCENT_SECRET_KEY
						}
						console.log('✅ Found COS credentials in env_content')
					} else {
						console.log('⚠️  env_content does not contain TENCENT_SECRET_ID or TENCENT_SECRET_KEY')
					}
				} catch (e) {
					console.warn('❌ Failed to parse env_content:', e)
				}
			}
			
			if (!cosCredentials && response.TENCENT_SECRET_ID && response.TENCENT_SECRET_KEY) {
				cosCredentials = {
					secretId: response.TENCENT_SECRET_ID,
					secretKey: response.TENCENT_SECRET_KEY
				}
				console.log('✅ Found COS credentials in direct response fields')
			}
			
			if (cosCredentials) {
				try {
					uni.setStorageSync('cosCredentials', cosCredentials)
					console.log('💾 COS credentials saved to storage')
					
					if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.setCOSCredentials) {
						console.log('💾 Saving COS credentials via Electron API...')
						window.electronAPI.setCOSCredentials(
							cosCredentials.secretId,
							cosCredentials.secretKey
						).then((saveResult) => {
							console.log('   Save result:', saveResult)
							if (saveResult && saveResult.success) {
								console.log('✅ COS credentials saved successfully via Electron')
							} else {
								console.warn('⚠️  Failed to save COS credentials via Electron:', saveResult?.error || 'Unknown error')
							}
						}).catch((error) => {
							console.error('❌ Error saving COS credentials via Electron:', error)
						})
					}
				} catch (e) {
					console.error('Failed to save COS credentials:', e)
				}
			} else {
				console.log('⚠️  No COS credentials found in login response')
			}
		},
		
		storeUserSession(username, token) {
			const sessionData = {
				username: username,
				loginTime: new Date().toISOString(),
				isAuthenticated: true,
				token: token || null
			}
			
			try {
				uni.setStorageSync('nebulaSession', sessionData)
				if (token) {
					uni.setStorageSync('authToken', token)
				}
				console.log('User session stored')
			} catch (e) {
				console.error('Failed to store session:', e)
			}
		},
		
		async redirectToMainApp() {
			await this.requestMicrophonePermission()
			uni.reLaunch({
				url: '/pages/index/index'
			})
		},
		
		async requestMicrophonePermission() {
			try {
				console.log('🎤 Requesting microphone permission...')
				console.log('🎤 Microphone permission will be requested when recording starts')
			} catch (error) {
				console.log('⚠️ Permission request failed:', error)
			}
		},
		
		setLoading(isLoading) {
			this.isLoading = isLoading
			if (isLoading) {
				uni.showLoading({
					title: '登录中...',
					mask: true
				})
			} else {
				uni.hideLoading()
			}
		},
		
		showError(message) {
			this.showMessage(message, 'error')
		},
		
		showSuccess(message) {
			this.showMessage(message, 'success')
		},
		
		showMessage(text, type) {
			this.message = {
				text: text,
				type: type
			}
			
			const hideDelay = type === 'error' ? 3000 : 2000
			
			setTimeout(() => {
				if (this.message.text === text) {
					this.message.text = ''
				}
			}, hideDelay)
		},
		
		startFloatingAnimation() {
			const floatAnimation = () => {
				const time = Date.now() * 0.001
				const yOffset = Math.sin(time) * 3
				this.floatingOffset = yOffset
				if (this.isFloating) {
					this.animationId = requestAnimationFrame(floatAnimation)
				}
			}
			
			floatAnimation()
		},
		
		onInputFocus() {
			this.isFloating = false
			if (this.animationId) {
				cancelAnimationFrame(this.animationId)
				this.floatingOffset = 0
			}
		},
		
		onInputBlur() {
			setTimeout(() => {
				const activeElement = document.activeElement
				const isInputFocused = activeElement && (
					activeElement.id === 'username' || 
					activeElement.id === 'password'
				)
				if (!isInputFocused) {
					this.isFloating = true
					this.startFloatingAnimation()
				}
			}, 100)
		}
	}
}
</script>

<style scoped>

.container {
    height: 100vh;
    background: linear-gradient(135deg, #87CEEB 0%, #5DADE2 50%, #3498DB 100%);
    display: flex;
    justify-content: center;
    align-items: center;
    position: relative;
    padding: 20px;
    box-sizing: border-box;
    overflow: hidden;
}

.login-form {
    background: rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(10px);
    border-radius: 20px;
    padding: 60px 50px;
    width: 100%;
    max-width: 100%;
    text-align: center;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
}

.app-title {
    font-size: 72px;
    font-weight: 700;
    color: white;
    margin-bottom: 30px;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    font-style: italic;
    letter-spacing: -2px;
}

.login-title {
    font-size: 28px;
    font-weight: 400;
    color: white;
    margin-bottom: 40px;
    opacity: 0.9;
}

.form {
    width: 100%;
}

.input-group {
    margin-bottom: 20px;
}

.input-group input {
    padding: 16px 20px;
    font-size: 16px;
    border: none;
    border-radius: 25px;
    background: rgba(255, 255, 255, 0.9);
    color: #333;
    outline: none;
    transition: all 0.3s ease;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
}

.input-group input.error-input {
    border: 2px solid #e74c3c;
}

.input-group input::placeholder {
    color: #999;
    font-weight: 300;
}

.input-group input:focus {
    background: rgba(255, 255, 255, 1);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
    transform: translateY(-1px);
}

.login-button {
    width: 100%;
    min-height: 54px;
    height: 54px;
    padding: 0 20px;
    font-size: 18px;
    font-weight: 600;
    color: white;
    background: linear-gradient(135deg, #3498DB, #2980B9);
    border: none;
    border-radius: 25px;
    cursor: pointer;
    transition: all 0.3s ease;
    margin-top: 20px;
    box-shadow: 0 4px 15px rgba(52, 152, 219, 0.3);
    display: flex;
    align-items: center;
    justify-content: center;
}

.login-button:hover {
    background: linear-gradient(135deg, #2980B9, #1F4E79);
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(52, 152, 219, 0.4);
}

.login-button:active {
    transform: translateY(0);
    box-shadow: 0 2px 10px rgba(52, 152, 219, 0.3);
}

.form-footer {
    margin-top: 30px;
}

.forgot-password {
    color: white;
    text-decoration: none;
    font-size: 14px;
    opacity: 0.8;
    transition: opacity 0.3s ease;
}

.forgot-password:hover {
    opacity: 1;
    text-decoration: underline;
}

/* Responsive design */
@media (max-width: 480px) {
    .container {
        padding: 15px;
    }
    
    .login-form {
        width: 100%;
        padding: 40px 25px;
    }
    
    .app-title {
        font-size: 48px;
        margin-bottom: 20px;
    }
    
    .login-title {
        font-size: 22px;
        margin-bottom: 30px;
    }
    
    .input-group input {
        padding: 14px 18px;
        font-size: 15px;
    }
    
    .login-button {
        min-height: 50px;
        height: 50px;
        padding: 0 18px;
        font-size: 16px;
    }
}

@media (max-width: 360px) {
    .app-title {
        font-size: 40px;
    }
    
    .login-title {
        font-size: 20px;
    }
    
    .input-group input {
        padding: 12px 16px;
        font-size: 14px;
    }
    
    .login-button {
        min-height: 48px;
        height: 48px;
        padding: 0 16px;
        font-size: 15px;
    }
}

/* Toast styles */
.toast {
    position: fixed;
    top: 40px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 24px;
    border-radius: 25px;
    font-size: 14px;
    font-weight: 500;
    animation: slideDown 0.3s ease-out;
    backdrop-filter: blur(10px);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
    z-index: 1000;
    min-width: 200px;
    max-width: 80%;
}

.toast.success {
    background: rgba(39, 174, 96, 0.95);
    color: white;
    border: 1px solid rgba(39, 174, 96, 0.4);
}

.toast.error {
    background: rgba(231, 76, 60, 0.95);
    color: white;
    border: 1px solid rgba(231, 76, 60, 0.4);
}

.toast-icon {
    font-size: 16px;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
}

.toast-text {
    flex: 1;
    text-align: center;
}

@keyframes slideDown {
    from {
        opacity: 0;
        transform: translateX(-50%) translateY(-20px);
    }
    to {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
    }
}

/* Error message styles */
.error-message {
    color: #e74c3c;
    background: rgba(231, 76, 60, 0.1);
    border: 1px solid rgba(231, 76, 60, 0.3);
    border-radius: 15px;
    padding: 10px 15px;
    margin-bottom: 20px;
    font-size: 14px;
    display: none;
}

.success-message {
    color: #27ae60;
    background: rgba(39, 174, 96, 0.1);
    border: 1px solid rgba(39, 174, 96, 0.3);
    border-radius: 15px;
    padding: 10px 15px;
    margin-bottom: 20px;
    font-size: 14px;
    display: none;
}
</style>
