<template>
	<view class="container" :style="{ paddingTop: statusBarHeight + 'px' }">
		<view class="header">
			<h1 class="app-title">Nebula</h1>
			<button class="logout-btn" id="logoutBtn" @click="handleLogout">退出登录</button>
		</view>

		<view class="dashboard-content" id="dashboardContent">
			<view class="control-panel">
				<h2 class="panel-title">开始上课</h2>
				
				<view class="recording-mode-section">
					<view class="mode-toggle">
						<button class="mode-btn" :class="{ active: recordingMode === 'normal' }" @click="setRecordingMode('normal')">
							
							<text>普通模式</text>
						</button>
						<button class="mode-btn" :class="{ active: recordingMode === 'timer' }" @click="setRecordingMode('timer')">
							
							<text>定时模式</text>
						</button>
					</view>
					
					<view class="timer-duration-section" v-if="recordingMode === 'timer'">
						<view class="duration-select-wrapper">
							<text class="duration-label">录制时长：</text>
							<view class="duration-select-container">
								<picker class="duration-select" :range="durationOptions" :value="durationIndex" @change="onDurationChange">
									<view class="picker-text">{{ durationOptions[durationIndex] }}</view>
								</picker>
								<input 
									type="digit" 
									placeholder="分钟"
									v-model="customDuration"
									class="custom-duration-input"
									v-if="showCustomDuration"
									@input="onCustomDurationInput"
									@blur="onCustomDurationBlur"
									@confirm="onCustomDurationConfirm"
								>
							</view>
						</view>
					</view>
					
					<view class="duration-select-wrapper" style="margin-top:10px;">
						<text class="duration-label">您的位置</text>
						<view class="duration-select-container">
							<picker class="duration-select" :range="locationOptions" :value="locationIndex" @change="onLocationChange">
								<view class="picker-text">{{ locationOptions[locationIndex] }}</view>
							</picker>
						</view>
						<button class="help-plain" @click="showLocationHelp" style="margin-left:8px;">
							<text class="icon-text">❓</text>
						</button>
					</view>
<!-- v-if="showCountdown" -->
					<view class="timer-countdown" v-if="showCountdown">
						<view class="countdown-icon">⏱️</view>
						<view class="countdown-text">
							<text class="countdown-label">剩余：</text>
							<text class="countdown-time">{{ countdownTime }}</text>
						</view>
					</view>
				</view>

				<view class="student-id-section">
					<view class="input-validation" :class="validationClass">{{ validationMessage }}</view>
					<view class="input-group">
						<view class="input-group-with-dropdown">
							<input 
								type="text" 
								v-model="studentId"
								placeholder="请输入学生ID（必填）"
								required
								@input="validateStudentId"
								@blur="validateStudentId"
								:disabled="classStarted"
							>
							<button class="dropdown-btn" @click="toggleDropdown" :disabled="classStarted">
								<text class="dropdown-icon">{{ showStudentDropdown ? '▲' : '▼' }}</text>
							</button>
						</view>
						<view class="dropdown-menu" v-if="showStudentDropdown">
							<view class="dropdown-header">
								<text class="dropdown-title">历史学生ID</text>
								<view class="dropdown-actions">
									<button class="add-history-btn" @click.stop="showAddStudentDialog">
									
										<text>添加</text>
									</button>
									<button class="clear-history-btn" @click.stop="clearStudentHistory">
									<text class="icon-text" style="color: #999; font-size: 20px;">✕</text>
								</button>
								</view>
							</view>
							<view class="dropdown-list">
								<view class="dropdown-empty" v-if="studentHistory.length === 0">
									
									<text>暂无历史记录</text>
								</view>
								<view v-for="(item, index) in studentHistory" :key="index" class="dropdown-item">
									<view class="dropdown-item-content" @click="selectStudent(item.id)">
										<text class="student-name">{{ item.customName || item.name || item.id }}</text>
										<text class="student-id">{{ item.id }}</text>
									</view>
									<view class="dropdown-item-actions">
										<button class="dropdown-action-btn edit-btn" @click.stop="showEditStudentDialog(item, index)">
											<text class="icon-text" style="color: #1989fa; font-size: 18px;">✏️</text>
										</button>
										<button class="dropdown-action-btn delete-btn" @click.stop="handleDeleteStudent(index)">
											<text class="icon-text" style="color: #ff4d4f; font-size: 18px;">🗑️</text>
										</button>
									</view>
								</view>
							</view>
						</view>
					</view>
				</view>

				<view class="control-buttons">
					<view class="record-button-container">
						<button class="record-btn" :class="{ recording: isRecording }" @click="toggleRecording">
							<view class="record-indicator"></view>
						</button>
						<text class="record-label">{{ recordLabel }}</text>
					</view>
					
					<button class="start-class-btn" :class="{ active: classStarted }" :disabled="isLoading" @click="toggleClass">
						<text class="btn-text" v-if="!isLoading">{{ classStarted ? '停止上课' : '准备开始' }}</text>
						<view class="btn-loader" v-else></view>
					</button>
				</view>

				<view class="status-display">
					<view class="status-item">
						<text class="status-label">状态:</text>
						<text class="status-value">{{ status }}</text>
					</view>
					<view class="status-item">
						<text class="status-label">模式:</text>
						<text class="status-value">{{ recordingMode === 'timer' ? `定时模式 (${timerDuration}分钟)` : '普通模式' }}</text>
					</view>
					<view class="status-item">
						<text class="status-label">用户:</text>
						<text class="status-value">{{ username }}</text>
					</view>
				</view>
			</view>
		</view>

		<view class="welcome-overlay" v-if="showWelcome">
			<view class="welcome-content">
				<h2>欢迎使用 Nebula</h2>
				<p>智能课堂监测系统</p>
				<view class="welcome-loader"></view>
			</view>
		</view>

		<view class="processing-overlay" v-if="showProcessing">
			<view class="processing-content">
				<view class="processing-icon">
					<view class="spinner"></view>
				</view>
				<h2>{{ processingTitle }}</h2>
				<p>{{ processingMessage }}</p>
				<view class="processing-steps">
					<view class="step" :class="{ active: stepStatus.upload === 'active', completed: stepStatus.upload === 'completed' }">
						<view class="step-icon">{{ stepStatus.upload === 'completed' ? '✅' : '⏳' }}</view>
						<text class="step-text">正在上传音频到云端...</text>
					</view>
					
					<!-- 上传进度条 -->
					<view class="progress-container" v-if="isUploading">
						<view class="progress-bar">
							<view class="progress-fill" :style="{ width: uploadProgress + '%' }"></view>
						</view>
						<view class="progress-info">
							<text class="progress-percentage">{{ uploadProgress }}%</text>
						</view>
					</view>
				</view>
				<view class="processing-warning">
					<text class="warning-icon">⚠️</text>
					<text>{{ processingWarning }}</text>
				</view>
			</view>
		</view>
		
		<view class="custom-toast" v-if="notification.show" :class="notification.type">
			<text class="toast-icon">{{ notification.type === 'success' ? '✓' : (notification.type === 'error' ? '✕' : 'ℹ') }}</text>
			<text class="toast-text">{{ notification.message }}</text>
		</view>

		<!-- 手动添加学生模态框 -->
		<view class="custom-modal-overlay" v-if="addStudentModalVisible" @click="handleAddStudentCancel">
			<view class="custom-modal" @click.stop style="width: 90%; max-width: 500px; border-radius: 12px; padding: 20px; background-color: #fff;">
				<view class="modal-content">
					<!-- 模态框头部 -->
					<view class="modal-header">
						<view class="modal-title">手动添加学生</view>
						<button
							class="close-btn"
							@click="handleAddStudentCancel"
							style="padding: 0; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border: none; background: transparent; font-size: 24px; color: #999;"
						>
							×
						</button>
					</view>
					
					<!-- 模态框副标题 -->
					<view class="modal-subtitle">提前创建学生记录，方便下次快速选择</view>
					
					<!-- 学生ID输入 -->
					<view class="form-item">
						<view class="form-label">学生ID</view>
						<input
							type="text"
							v-model="studentIdInput"
							placeholder="请输入学生ID (仅字母/数字/_/-)"
							class="custom-input"
						>
					</view>
					
					<!-- 学生姓名输入 -->
					<view class="form-item">
						<view class="form-label">学生姓名</view>
						<input
							type="text"
							v-model="studentNameInput"
							placeholder="请输入要显示的姓名"
							maxlength="20"
							class="custom-input"
						>
						<view class="form-hint">姓名仅用于历史列表显示，可随时修改</view>
					</view>
					
					<!-- 模态框底部按钮 -->
					<view class="modal-actions">
						<button class="custom-btn default-btn" @click="handleAddStudentCancel">取消</button>
						<button class="custom-btn primary-btn" @click="handleAddStudentConfirm">保存到历史</button>
					</view>
				</view>
			</view>
		</view>
		
		<!-- 编辑学生模态框 -->
		<view class="custom-modal-overlay" v-if="editStudentModalVisible" @click="handleEditStudentCancel">
			<view class="custom-modal" @click.stop style="width: 90%; max-width: 500px; border-radius: 12px; padding: 20px; background-color: #fff;">
				<view class="modal-content">
					<!-- 模态框头部 -->
					<view class="modal-header">
						<view class="modal-title">编辑学生信息</view>
						<button
							class="close-btn"
							@click="handleEditStudentCancel"
							style="padding: 0; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border: none; background: transparent; font-size: 24px; color: #999;"
						>
							×
						</button>
					</view>
					
					<!-- 学生ID显示 -->
					<view class="form-item">
						<view class="form-label">学生ID</view>
						<input
							type="text"
							v-model="editStudentIdInput"
							readonly
							class="custom-input readonly"
						>
					</view>
					
					<!-- 学生姓名输入 -->
					<view class="form-item">
						<view class="form-label">学生姓名</view>
						<input
							type="text"
							v-model="editStudentNameInput"
							placeholder="请输入要显示的姓名"
							maxlength="20"
							class="custom-input"
						>
						<view class="form-hint">姓名仅用于历史列表显示，可随时修改</view>
					</view>
					
					<!-- 模态框底部按钮 -->
					<view class="modal-actions">
						<button class="custom-btn default-btn" @click="handleEditStudentCancel">取消</button>
						<button class="custom-btn primary-btn" @click="handleEditStudentConfirm">保存修改</button>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
import audioUpload from '@/api/audio-upload'
import httpRequest from '@/http/request.js' // 重命名以避免冲突
import transcribeAnalyze from '@/api/transcribe-analyze'
import api from '@/api' // 使用api作为统一变量名
// 不再使用cos-presigned-url接口
// const cosPresignedUrl = apiExport.cosPresignedUrl
import cosConfig from '@/cos_config.js'
import ChunkedUploader from '@/utils/chunkedUploader.js' // 保留旧上传器，以便需要时使用
import FileChunkReader from '@/utils/fileChunkReader.js'
import AudioPartUploader from '@/utils/audioPartUploader.js'
import LargeFileUploader from '@/utils/largeFileUploader.js' // 导入大文件上传工具（非分片）
// import COSDirectUploader from '@/utils/cosDirectUploader.js' // 不再使用STS临时密钥上传
import COSMultipartUploader from '@/utils/cosMultipartUploader.js'

import audioRecorder from '@/utils/audioRecorder'; // 导入录音工具

export default {

		data() {
			return {
			statusBarHeight: 0,
			durationOptions: ['5分钟', '10分钟', '15分钟', '30分钟', '45分钟', '60分钟', '自定义'],
			durationIndex: 2,
			durationValues: [5, 10, 15, 30, 45, 60, 0],
			locationOptions: ['中国', '欧洲', '北美'],
			locationIndex: 1,
			customDuration: '',
			showCustomDuration: false,
			showCountdown: false,
			countdownTime: '00:00',
			studentId: '',
			showStudentDropdown: false,
			addStudentModalVisible: false,
			studentIdInput: '',
			studentNameInput: '',
			editStudentModalVisible: false,
			editStudentIdInput: '',
			editStudentNameInput: '',
			editStudentIndex: -1,
			studentHistory: [],
			status: '待机中',
			username: '-',
			showWelcome: true,
			showProcessing: false,
			processingTitle: '正在上传音频...',
			processingMessage: '请保持设备开启，不要关闭设备',
			processingWarning: '正在上传中 ~ 请耐心等待',
			
			isRecording: false,
			classStarted: false,
			isLoading: false,
			recordingMode: 'timer',
			currentMode: 'offline',
			timerDuration: 15,
			recordLabel: '点击开始',
			
			validationMessage: '',
			validationClass: '',
			
			timerInterval: null,
			countdownInterval: null,
			timerEndTime: null,
			

			mediaRecorder: null,
			audioChunks: [],
			stream: null,
			
			// COS上传相关状态
			uploadTaskInfo: null, // 存储上传任务信息
			uploadedChunks: 0, // 已上传分片数量
			isUploading: false, // 上传状态
			totalUploadedSize: 0, // 总上传大小
			cosUploadEnabled: true, // 是否启用COS上传
			
			stepStatus: {
				upload: 'active'
			},
			
			notification: {
				show: false,
				message: '',
				type: 'info'
			},
			
			// 上传进度相关状态
			uploadProgress: 0,      // 上传进度百分比(0-100)
			isUploading: false,     // 是否正在上传中
			uploadedChunks: 0,      // 已上传块数
			totalChunks: 0,         // 总块数

			// 分片上传串行队列
			_uploadQueue: [],
			_uploadQueueProcessing: false,
			_uploadQueueError: null,
			directCosUploader: null
		}
	},
	
	onLoad() {
		const app = getApp()
		this.statusBarHeight = app.globalData?.statusBarHeight || 0
		this.loadUserInfo()
		this.loadStudentHistory()

		this.checkAndLoadCOSCredentials()
		this.loadBucketPreference()
		this.fetchAllStudentNames()
		
		setTimeout(() => {
			this.showWelcome = false
		}, 2000)
	},
	
	onUnload() {
		this.clearTimer()
		this.cleanup()
	},
	
	methods: {
		loadUserInfo() {
			try {
				const session = uni.getStorageSync('nebulaSession')
				if (session && session.username) {
					this.username = session.username
				}
			} catch (e) {
				console.error('Failed to load user info:', e)
			}
		},
		
		async checkAndLoadCOSCredentials() {
			console.log('🔍 Checking COS credentials...')
			
			const credentials = uni.getStorageSync('cosCredentials')
			if (credentials && credentials.secretId && credentials.secretKey) {
				console.log('✅ COS credentials already configured')
				return
			}
			
			console.log('⚠️  No COS credentials found, attempting to fetch from API...')
			await this.fetchCOSCredentialsFromAPI()
		},
		
		async fetchCOSCredentialsFromAPI() {
			try {
				const session = uni.getStorageSync('nebulaSession')
				const authToken = session && session.token ? session.token : null
				
				const baseURL = 'https://jsbgwdooqbgq.sealosbja.site'
				
				const possibleEndpoints = [
					'/nodejs/api/user/info',
					'/nodejs/api/user/config',
					'/nodejs/api/config/cos',
					'/api/user/info',
					'/api/user/config',
					'/api/config/cos'
				]
				
				for (const endpoint of possibleEndpoints) {
					try {
						console.log(`   Trying endpoint: ${endpoint}`)
						
						const headers = {
							'Content-Type': 'application/json'
						}
						
						if (authToken) {
							headers['Authorization'] = `Bearer ${authToken}`
						}
						
						const response = await uni.request({
							url: `${baseURL}${endpoint}`,
							method: 'GET',
							header: headers
						})
						
						if (response.statusCode !== 200) {
							console.log(`   Endpoint ${endpoint} returned status ${response.statusCode}`)
							continue
						}
						
						const data = response.data
						console.log(`   Response from ${endpoint}:`, data)
						
						let cosCredentials = null
						
						if (data.env_content) {
							try {
								console.log('   Found env_content, parsing...')
								console.log('   env_content type:', typeof data.env_content)
								
								let envData = data.env_content
								
								if (typeof data.env_content === 'string') {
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
									envData = data.env_content
								}
								
								if (envData.TENCENT_SECRET_ID && envData.TENCENT_SECRET_KEY) {
									cosCredentials = {
										secretId: envData.TENCENT_SECRET_ID,
										secretKey: envData.TENCENT_SECRET_KEY
									}
								}
							} catch (e) {
								console.warn('   Failed to parse env_content:', e)
							}
						}
						
						if (!cosCredentials && data.TENCENT_SECRET_ID && data.TENCENT_SECRET_KEY) {
							cosCredentials = {
								secretId: data.TENCENT_SECRET_ID,
								secretKey: data.TENCENT_SECRET_KEY
							}
						}
						
						if (!cosCredentials && data.user) {
							if (data.user.TENCENT_SECRET_ID && data.user.TENCENT_SECRET_KEY) {
								cosCredentials = {
									secretId: data.user.TENCENT_SECRET_ID,
									secretKey: data.user.TENCENT_SECRET_KEY
								}
							}
						}
						
						if (!cosCredentials && data.config) {
							if (data.config.TENCENT_SECRET_ID && data.config.TENCENT_SECRET_KEY) {
								cosCredentials = {
									secretId: data.config.TENCENT_SECRET_ID,
									secretKey: data.config.TENCENT_SECRET_KEY
								}
							}
						}
						
						if (cosCredentials) {
							console.log('✅ Found COS credentials from API, saving...')
							await this.saveCOSCredentials(cosCredentials.secretId, cosCredentials.secretKey)
							return
						}
					} catch (error) {
						console.log(`   Endpoint ${endpoint} failed or not available:`, error.message)
						continue
					}
				}
				
				console.warn('⚠️  Could not fetch COS credentials from any API endpoint')
				console.warn('   Please configure credentials manually or ensure API returns them during login')
			} catch (error) {
				console.error('❌ Error fetching COS credentials from API:', error)
			}
		},
		
		async saveCOSCredentials(secretId, secretKey) {
			try {
				console.log('💾 Saving COS credentials...')
				uni.setStorageSync('cosCredentials', {
					secretId: secretId,
					secretKey: secretKey
				})
				console.log('✅ COS credentials saved successfully')
				return true
			} catch (error) {
				console.error('❌ Error saving COS credentials:', error)
				return false
			}
		},
		
		loadBucketPreference() {
			try {
				const pref = uni.getStorageSync('locationPreference')
				if (pref && typeof pref.regionIndex !== 'undefined') {
					this.locationIndex = pref.regionIndex
				}
			} catch (error) {
				console.error('Failed to load bucket preference:', error)
			}
		},
		
		loadStudentHistory() {
			try {
				console.log('Loading student history...')
				const history = uni.getStorageSync('studentHistory')
				console.log('Raw history from storage:', JSON.stringify(history, null, 2))
				
				if (history && Array.isArray(history)) {
					// 验证并过滤有效的历史记录项
					const validHistory = history.filter(item => 
						item && typeof item === 'object' && 
						typeof item.id === 'string' && item.id.trim()
					)
					
					// 按lastUsed时间排序，确保最新使用的在前面
					validHistory.sort((a, b) => {
						if (!a.lastUsed) return 1
						if (!b.lastUsed) return -1
						return new Date(b.lastUsed) - new Date(a.lastUsed)
					})
					
					this.studentHistory = validHistory
					console.log('Student history loaded successfully:', JSON.stringify(validHistory, null, 2))
				} else {
					this.studentHistory = []
					console.log('No student history found or invalid format')
				}
			} catch (e) {
				console.error('Failed to load student history:', e)
				console.error('Error details:', e.stack)
				this.studentHistory = []
			}
		},
		
		// 显示编辑学生对话框
		showEditStudentDialog(item, index) {
			this.editStudentIndex = index
			this.editStudentIdInput = item.id
			this.editStudentNameInput = item.customName || ''
			this.editStudentModalVisible = true
		},
		
		// 处理编辑学生确认
			handleEditStudentConfirm() {
				if (!this.editStudentIdInput.trim()) {
					this.showNotification('学生ID不能为空', 'error')
					return
				}
				
				// 确保索引有效
				if (this.editStudentIndex < 0 || this.editStudentIndex >= this.studentHistory.length) {
					this.showNotification('无效的学生记录', 'error')
					return
				}
				
				// 更新学生历史记录
				this.studentHistory[this.editStudentIndex] = {
					...(this.studentHistory[this.editStudentIndex] || {}),
					customName: this.editStudentNameInput.trim(),
					lastUsed: new Date().toISOString() // 更新最后使用时间
				}
				
				// 保存到本地存储
				try {
					this.saveStudentHistory(this.studentHistory)
					this.showNotification('学生信息已更新', 'success')
				} catch (e) {
					console.error('Failed to save student history:', e)
					this.showNotification('保存失败，请重试', 'error')
				}
				
				// 关闭对话框
				this.editStudentModalVisible = false
				this.editStudentIdInput = ''
				this.editStudentNameInput = ''
				this.editStudentIndex = -1
			},
		
		// 处理编辑学生取消
		handleEditStudentCancel() {
			this.editStudentModalVisible = false
			this.editStudentIdInput = ''
			this.editStudentNameInput = ''
			this.editStudentIndex = -1
		},
		
		// 处理删除学生
			handleDeleteStudent(index) {
				// 确认删除
				uni.showModal({
					title: '确认删除',
					content: '确定要删除这个学生记录吗？',
					confirmText: '删除',
					confirmColor: '#ff4d4f',
					cancelText: '取消',
					success: (res) => {
						if (res.confirm) {
							// 从数组中删除
							this.studentHistory.splice(index, 1)
							
							// 保存到本地存储
							try {
								this.saveStudentHistory(this.studentHistory)
								this.showNotification('学生记录已删除', 'success')
							} catch (e) {
								console.error('Failed to save student history:', e)
								this.showNotification('删除失败，请重试', 'error')
							}
						}
					}
				})
			},
		

		
		async requestMicrophonePermission() {
			return new Promise((resolve, reject) => {
				// 检查平台
				const platform = uni.getSystemInfoSync().platform
				
				if (platform === 'ios') {
					// iOS平台使用uni.authorize请求麦克风权限
					uni.getSetting({
						success: (res) => {
							if (!res.authSetting['scope.record']) {
								// 未授权，请求权限
								uni.authorize({
									scope: 'scope.record',
									success: () => {
										console.log('iOS microphone permission granted')
										resolve()
									},
									fail: (err) => {
										console.error('iOS microphone permission denied:', err)
										// 如果用户拒绝了权限，引导用户去设置页面开启
										uni.showModal({
											title: '麦克风权限',
											content: '需要麦克风权限才能进行录音，请在设置中开启权限。',
											confirmText: '去设置',
											cancelText: '取消',
											success: (modalRes) => {
												if (modalRes.confirm) {
													// 打开设置页面
													uni.openSetting({
														success: (settingRes) => {
															if (settingRes.authSetting['scope.record']) {
																console.log('用户在设置中开启了麦克风权限')
																resolve()
															} else {
																reject(new Error('无法访问麦克风。请在设置中启用麦克风权限。'))
															}
														},
														fail: (settingErr) => {
															console.error('打开设置页面失败:', settingErr)
															reject(new Error('无法访问麦克风设置。'))
														}
													})
												} else {
													reject(new Error('需要麦克风权限才能进行录音。'))
												}
											}
										})
									}
								})
							} else {
								// 已授权
								resolve()
							}
						}
					})
				} else if (platform === 'android') {
					// Android平台使用NativeJS检查权限
					const main = plus.android.runtimeMainActivity()
					const PackageManager = plus.android.importClass('android.content.pm.PackageManager')
					
					if (main.checkSelfPermission('android.permission.RECORD_AUDIO') !== PackageManager.PERMISSION_GRANTED) {
						// 未授权，请求权限
						const permissions = ['android.permission.RECORD_AUDIO']
						plus.android.invoke(main, 'requestPermissions', permissions, 0)
						
						// 等待权限请求结果
						const handler = plus.globalEvent.addEventListener('onRequestPermissionsResult', (e) => {
							if (e.granted) {
								console.log('Android microphone permission granted')
								plus.globalEvent.removeEventListener('onRequestPermissionsResult', handler)
								resolve()
							} else {
								console.error('Android microphone permission denied')
								plus.globalEvent.removeEventListener('onRequestPermissionsResult', handler)
								reject(new Error('无法访问麦克风。请在设置中启用麦克风权限。'))
							}
						})
					} else {
						// 已授权
						resolve()
					}
				} else {
					// 其他平台使用默认方式
					resolve()
				}
			})
		},
		
		// Android Native录音实现
	startAndroidNativeRecording() {
		try {
			// 获取当前时间用于生成文件名
			const date = new Date()
			// Android使用MPEG_4格式，对应.m4a扩展名
			const fileName = `audio_${date.getTime()}.m4a`
			
			// 导入Android类
			const Context = plus.android.importClass('android.content.Context')
			const MediaRecorder = plus.android.importClass('android.media.MediaRecorder')
			const Environment = plus.android.importClass('android.os.Environment')
			const AudioSource = plus.android.importClass('android.media.MediaRecorder$AudioSource')
			const OutputFormat = plus.android.importClass('android.media.MediaRecorder$OutputFormat')
			const AudioEncoder = plus.android.importClass('android.media.MediaRecorder$AudioEncoder')
			
			// 获取应用上下文
			const main = plus.android.runtimeMainActivity()
			const context = plus.android.invoke(main, 'getApplicationContext')
			
			// 创建录音器实例
			const recorder = new MediaRecorder()
			
			// 设置音频源
			plus.android.invoke(recorder, 'setAudioSource', AudioSource.MIC)
			
			// 设置输出格式
			plus.android.invoke(recorder, 'setOutputFormat', OutputFormat.MPEG_4)
			
			// 设置输出文件名
			const externalFilesDir = plus.android.invoke(context, 'getExternalFilesDir', null)
			const absPath = plus.android.invoke(externalFilesDir, "getAbsolutePath")
			const filePath = `${absPath}/Nebula/${fileName}`
			this.audioRecorder.nativeAudioPath = filePath
			
			// 创建目录（如果不存在）
			const file = plus.android.importClass('java.io.File')
			const dir = new file(`${absPath}/Nebula`)
			if (!plus.android.invoke(dir, 'exists')) {
				plus.android.invoke(dir, 'mkdirs')
			}
			
			// 验证目录创建是否成功
			if (!plus.android.invoke(dir, 'exists')) {
				throw new Error('无法创建录音目录')
			}
			
			// 设置输出文件路径
			plus.android.invoke(recorder, 'setOutputFile', filePath)
			console.log('录音文件路径设置成功:', filePath)
			
			// 设置音频编码器
			plus.android.invoke(recorder, 'setAudioEncoder', AudioEncoder.AAC)
			
			// 设置音频采样率
			plus.android.invoke(recorder, 'setAudioSamplingRate', 44100)
			
			// 设置音频比特率
			plus.android.invoke(recorder, 'setAudioEncodingBitRate', 128000)
			
			// 设置音频通道数
			plus.android.invoke(recorder, 'setAudioChannels', 1)
			
			// 准备并开始录音
			plus.android.invoke(recorder, 'prepare')
			plus.android.invoke(recorder, 'start')
			
			// 保存录音器实例
			this.audioRecorder.nativeRecorder = recorder
			this.audioRecorder.isAndroidNative = true
			
			console.log('Android Native recording started:', filePath)
			
			return true
		} catch (error) {
			console.error('Android Native recording error:', error)
			throw new Error('Android Native录音失败: ' + error.message)
		}
	},
	
	// 停止Android Native录音
	stopAndroidNativeRecording() {
		try {
			if (this.audioRecorder.nativeRecorder) {
				// 停止录音
				plus.android.invoke(this.audioRecorder.nativeRecorder, 'stop')
				
				// 释放资源
				plus.android.invoke(this.audioRecorder.nativeRecorder, 'release')
				this.audioRecorder.nativeRecorder = null
				
				const filePath = this.audioRecorder.nativeAudioPath
				console.log('Android Native recording stopped:', filePath)
				
				return filePath
			}
			return null
		} catch (error) {
			console.error('Stop Android Native recording error:', error)
			throw new Error('停止Android Native录音失败: ' + error.message)
		}
	},

	getSelectedUploadTarget() {
		const targets = [
			{ label: '中国', region: 'ap-guangzhou' },
			{ label: '欧洲', region: 'eu-frankfurt' },
			{ label: '北美', region: null }
		]
		const target = targets[Number(this.locationIndex)] || targets[1]
		if (!target.region) {
			throw new Error('北美桶当前未配置，暂时无法直传，请先切换到欧洲或中国')
		}
		return target
	},

	updateDirectUploadProgress(status = {}) {
		if (typeof status.progress === 'number' && Number.isFinite(status.progress)) {
			this.uploadProgress = status.progress
		}
		if (typeof status.uploadedBytes === 'number') {
			this.totalUploadedSize = status.uploadedBytes
		}
		if (typeof status.uploadedParts === 'number') {
			this.uploadedChunks = status.uploadedParts
		}
	},

	async prepareDirectCosUpload() {
		if (this.directCosUploader) {
			return this.directCosUploader
		}

		const studentId = this.studentId.trim()
		const teacherId = this.username
		const target = this.getSelectedUploadTarget()

		this._uploadQueue = []
		this._uploadQueueProcessing = false
		this._uploadQueueError = null
		this.uploadProgress = 0
		this.totalUploadedSize = 0
		this.uploadedChunks = 0
		this.totalChunks = 0
		this.isUploading = false

		const uploader = new COSMultipartUploader({
			studentId,
			teacherId,
			region: target.region,
			partSize: 1024 * 1024,
			durationSeconds: 7200,
			fileName: `recording_${Date.now()}.wav`,
			onProgress: (status) => {
				this.updateDirectUploadProgress(status)
			}
		})

		await uploader.initialize()
		this.directCosUploader = uploader
		console.log('✅ 直传 COS multipart 初始化成功:', uploader.getUploadStatus())
		return uploader
	},

	async waitForUploadQueueIdle(timeoutMs = 300000) {
		const start = Date.now()
		while (this._uploadQueueProcessing || this._uploadQueue.length > 0) {
			if (this._uploadQueueError) {
				throw this._uploadQueueError
			}
			if (Date.now() - start > timeoutMs) {
				throw new Error('等待上传队列完成超时')
			}
			await new Promise(resolve => setTimeout(resolve, 100))
		}
		if (this._uploadQueueError) {
			throw this._uploadQueueError
		}
	},
	
	async startRecording() {
		if (audioRecorder.getRecordingState()) {
			console.log('Already recording')
			return
		}
		
		try {
			// 开启屏幕唤醒，确保录音时屏幕不熄灭
			// 在iOS上强制保持屏幕常亮，解决后台录音能力受限问题
			uni.setKeepScreenOn({ 
				keepScreenOn: true,
				success: () => {
					console.log('Screen keep on enabled during recording')
				},
				fail: (err) => {
					console.error('Failed to enable screen keep on:', err)
				}
			})
			
			const uploader = await this.prepareDirectCosUpload()
			console.log('🎯 当前直传目标:', uploader.getUploadStatus())

			// 使用导入的audioRecorder模块，添加分片检测回调
			const chunkCallback = (chunk) => {
				console.log('==================================')
				console.log('📦 分片信息:')
				console.log(`   大小: ${chunk.size} bytes (${Math.round(chunk.size / 1024)} KB)`)
				console.log(`   类型: ${chunk.type}`)
				console.log(`   PCM参数: 采样率=${chunk.pcmParams?.sampleRate}, 声道=${chunk.pcmParams?.channels}, 位深=${chunk.pcmParams?.bitsPerSample}`)
				console.log('==================================')

				if (this.directCosUploader) {
					this._uploadQueue.push(chunk)
					this._processUploadQueue()
				} else {
					console.error('❌ 直传上传器未初始化，跳过本次分片')
				}
			}
			
			await audioRecorder.startRecording(chunkCallback)
			
			console.log('Audio recording started with audioRecorder module')
			
			this.isRecording = true
			this.recordLabel = '录制中...'
			
		} catch (error) {
			console.error('Failed to start recording:', error);
			this.cleanup();
			throw error;
		}
	},
	
	// 串行处理上传队列，确保同一时间只有一个分片在上传
	async _processUploadQueue() {
		if (this._uploadQueueProcessing) return
		this._uploadQueueProcessing = true

		try {
			while (this._uploadQueue.length > 0) {
				const chunk = this._uploadQueue.shift()
				await this.handleChunkUpload(chunk)
			}
		} catch (error) {
			this._uploadQueueError = error
			this._uploadQueue = []
			console.error('❌ 队列中分片上传失败，停止后续上传:', error)
		} finally {
			this._uploadQueueProcessing = false
		}
	},

	// 处理分片上传
	async handleChunkUpload(chunk) {
		if (!this.directCosUploader) {
			throw new Error('直传上传器未初始化')
		}
		
		try {
			this.isUploading = true
			await this.directCosUploader.appendChunk(chunk)
			this.updateDirectUploadProgress(this.directCosUploader.getUploadStatus())
			console.log('✅ PCM 分片已直传到 COS multipart 会话')
			
		} catch (error) {
			this._uploadQueueError = error
			console.error('❌ 分片上传处理异常:', error)
			throw error
		} finally {
			this.isUploading = this._uploadQueueProcessing || this._uploadQueue.length > 0
		}
	},
	
	// 停止录音并上传最后一个分片
	async stopRecording() {
		if (!audioRecorder.getRecordingState()) {
			console.log('No active recording to stop')
			return null
		}
		
		try {
			await audioRecorder.stopRecording()
			await this.waitForUploadQueueIdle()
			
			console.log('Recording stopped')
			this.isRecording = false
			this.recordLabel = '点击开始'
			// 关闭屏幕唤醒
			uni.setKeepScreenOn({ keepScreenOn: false })

			console.log('==================================')
			console.log('📤 音频录制完成，待完成 COS multipart 合并')
			console.log(`   已上传分片数: ${this.uploadedChunks}`)
			console.log(`   已上传大小: ${this.totalUploadedSize} bytes`)
			console.log('==================================')

			return true
		} catch (error) {
			console.error('Failed to stop recording:', error)
			this.cleanup()
			throw error
		}
	},
		
		cleanup() {
		try {
			// 停止录音（如果正在录制）
			if (audioRecorder.getRecordingState()) {
				audioRecorder.stopRecording()
			}

			if (this.directCosUploader && !this.directCosUploader.isFinalized) {
				this.directCosUploader.abort()
			}
			
			// 重置组件状态
			this.isRecording = false
			this.recordLabel = '点击开始'
			this.directCosUploader = null
			this._uploadQueue = []
			this._uploadQueueProcessing = false
			this._uploadQueueError = null
			
			// 确保清理时关闭屏幕唤醒
			uni.setKeepScreenOn({ keepScreenOn: false })
			
			console.log('Recording cleanup completed')
		} catch (error) {
			console.error('Cleanup error:', error)
		}
	},
		
		async toggleRecording() {
			if (this.classStarted) {
				await this.stopClass()
			} else {
				await this.startClass()
			}
		},
		
		async toggleClass() {
			if (!this.classStarted) {
				await this.startClass()
			} else {
				await this.stopClass()
			}
		},
		
		async startClass() {
			try {
				if (!this.validateStudentId()) {
					this.showNotification('请输入有效的学生ID', 'error')
					return
				}
				
				const studentId = this.studentId.trim()
				
				this.isLoading = true
				
				try {
					await this.startRecording()
					console.log('Audio recording started successfully')
				} catch (recordingError) {
					console.error('Failed to start audio recording:', recordingError)
					this.showNotification('无法启动录音，请检查麦克风权限', 'error')
					throw recordingError
				}
				
				console.log('DEBUG: About to call Python with teacher_id:', this.username)
				console.log('DEBUG: Current user state before API call:', {
					currentUser: this.username,
					studentId: studentId,
					mode: this.currentMode
				})
				const result = await this.callMainPython(this.currentMode, 'start', studentId, this.username)
				
				if (result.success) {
					this.classStarted = true
					this.status = '上课中'
					
					if (this.recordingMode === 'timer') {
						this.startTimer()
						this.showNotification(`课程已开始 (定时模式: ${this.timerDuration}分钟, 学生: ${studentId})`, 'success')
					} else {
						this.showNotification(`课程已开始 (普通模式, 学生: ${studentId})`, 'success')
					}
					
					// 查找现有学生记录，保持 manualEntry 标志
					const existingStudent = this.studentHistory.find(item => item.id === studentId)
					this.addStudentToHistory(studentId, {
						manualEntry: existingStudent?.manualEntry || false,
						customName: existingStudent?.customName || null,
						presetName: existingStudent?.name || null
					}).catch(error => {
						console.error('Failed to add student to history:', error)
					})
					
					console.log(`Star-System started in ${this.currentMode} mode for student ${studentId}:`, result)
				} else {
					try {
						await this.stopRecording()
					} catch (e) {
						console.error('Error stopping recording after failed start:', e)
					}
					throw new Error(result.error || 'Failed to start Star-System')
				}
				
			} catch (error) {
				console.error('Failed to start class:', error)
				if (this.directCosUploader && !this.classStarted) {
					this.directCosUploader.abort()
					this.directCosUploader = null
				}
				this.showNotification(error.message || '启动课程失败', 'error')
			} finally {
				this.isLoading = false
			}
		},
		
		async stopClass() {
			try {
				console.log('🛑 stopClass called')
				const studentId = this.studentId.trim()
				const teacherId = this.username
				
				this.clearTimer()
				
				this.showProcessing = true
				this.processingTitle = '正在上传音频...'
				this.processingMessage = '请保持设备开启，不要关闭设备'
				this.stepStatus.upload = 'active'
				this.isUploading = true
				
				if (this.isRecording) {
					try {
						console.log('🛑 Stopping audio recording...')
						await this.stopRecording()
						console.log('🛑 Audio recording stopped')
					} catch (recordingError) {
						console.error('🛑 Error stopping recording:', recordingError)
						throw recordingError
					}
				} else {
					console.warn('🛑 No active recording to stop')
				}

				if (!this.directCosUploader) {
					throw new Error('音频上传器未初始化')
				}

				this.processingTitle = '正在完成云端上传...'
				const uploadResult = await this.directCosUploader.finalize()
				console.log('✅ COS 直传完成:', uploadResult)

				// 设置上传状态为完成
				this.stepStatus.upload = 'completed'
				this.isUploading = false
				this.uploadProgress = 100

				this.triggerAnalysisInBackground({
					fileUrl: uploadResult.fileUrl,
					studentId,
					teacherId
				})

				this.showProcessing = false
				this.showNotification('音频上传完成，分析已在后台开始', 'success')
				this.resetClassUI()
			
		} catch (error) {
			console.error('Failed to stop class:', error)
			this.showProcessing = false
			this.isUploading = false
			this.showNotification(error.message || '停止课程失败', 'error')
		}
		},

		triggerAnalysisInBackground({ fileUrl, studentId, teacherId }) {
			if (!fileUrl) {
				console.warn('No fileUrl, skip transcribe-and-analyze')
				return
			}

			const payload = {
				recording_mode: this.currentMode || 'offline',
				student_id: studentId,
				teacher_id: teacherId,
				MIC: {
					url: fileUrl
				}
			}

			console.log('🚀 后台触发分析:', payload)
			transcribeAnalyze.transcribeAndAnalyze(payload)
				.then((response) => {
					console.log('✅ 后台分析请求已完成:', response)
				})
				.catch((error) => {
					console.error('❌ 后台分析请求失败:', error)
				})
		},
		
		resetClassUI() {
			this.classStarted = false
			this.isRecording = false
			this.clearTimer()
			
			this.status = '待机中'
			this.recordLabel = '点击开始'
			this.processingWarning = '正在上传中 ~ 请耐心等待'
			this.stepStatus.upload = 'active'
			this.uploadProgress = 0
			this.isUploading = false
			this.totalUploadedSize = 0
			this.uploadedChunks = 0
			this.totalChunks = 0
			this.directCosUploader = null
			this._uploadQueue = []
			this._uploadQueueProcessing = false
			this._uploadQueueError = null
		},
		
		validateStudentId() {
			const studentId = this.studentId.trim()
			
			this.validationMessage = ''
			this.validationClass = ''
			
			if (studentId.length === 0) {
				this.validationMessage = '学生ID为必填项'
				this.validationClass = 'error'
				return false
			} else if (!/^[a-zA-Z0-9_-]+$/.test(studentId)) {
				this.validationMessage = '学生ID只能包含字母、数字、下划线和连字符'
				this.validationClass = 'error'
				return false
			} else {
				this.validationMessage = '学生ID有效'
				this.validationClass = 'success'
				return true
			}
		},
		
		setRecordingMode(mode) {
			if (this.classStarted) {
				this.showNotification('课程进行中，无法切换模式', 'warning')
				return
			}
			
			this.recordingMode = mode
			
			if (mode === 'normal') {
				this.showCountdown = false
			}
			
			console.log(`Recording mode set to: ${mode}`)
		},
		
		onDurationChange(e) {
			const index = e.detail.value
			console.log('onDurationChange - index:', index, 'durationIndex:', this.durationIndex)
			this.durationIndex = index
			const value = this.durationValues[index]
			console.log('onDurationChange - value:', value, 'showCustomDuration should be:', value === 0)
			
			if (value === 0) {
				this.showCustomDuration = true
			} else {
				this.showCustomDuration = false
				this.setTimerDuration(value)
			}
			console.log('onDurationChange - showCustomDuration:', this.showCustomDuration)
			
			this.$nextTick(() => {
				console.log('$nextTick - showCustomDuration:', this.showCustomDuration)
			})
		},
		
		onCustomDurationInput(e) {
			console.log('onCustomDurationInput - e:', e, 'e.detail.value:', e.detail?.value, 'e.target.value:', e.target?.value, 'this.customDuration:', this.customDuration)
			const value = parseInt(this.customDuration)
			console.log('onCustomDurationInput - parsed value:', value)
			if (value && value > 0) {
				this.setTimerDuration(value, true)
			}
		},
		
		onCustomDurationConfirm(e) {
			console.log('onCustomDurationConfirm - e:', e, 'e.detail.value:', e.detail?.value, 'e.target.value:', e.target?.value, 'this.customDuration:', this.customDuration)
			const value = parseInt(this.customDuration)
			console.log('onCustomDurationConfirm - parsed value:', value)
			if (!value || value < 1) {
				this.durationIndex = 2
				this.showCustomDuration = false
				this.setTimerDuration(15)
			}
		},
		
		onCustomDurationBlur() {
			console.log('onCustomDurationBlur - this.customDuration:', this.customDuration)
			const value = parseInt(this.customDuration)
			if (!value || value < 1) {
				this.durationIndex = 2
				this.showCustomDuration = false
				this.setTimerDuration(15)
			}
		},
		
		setTimerDuration(minutes, isCustom = false) {
			if (this.classStarted) {
				return
			}
			
			this.timerDuration = minutes
			
			if (!isCustom) {
				this.showCustomDuration = false
				const index = this.durationValues.indexOf(minutes)
				if (index !== -1) {
					this.durationIndex = index
				}
			} else {
				this.showCustomDuration = true
			}
			
			console.log(`Timer duration set to: ${minutes} minutes`)
		},
		
		startTimer() {
			if (this.recordingMode !== 'timer') {
				console.warn('⏰ startTimer called but not in timer mode')
				return
			}
			
			this.clearTimer()
			
			const durationMs = this.timerDuration * 60 * 1000
			this.timerEndTime = Date.now() + durationMs
			
			console.log(`⏰ Starting timer: ${this.timerDuration} minutes (${durationMs}ms)`)
			console.log(`⏰ Timer will expire at: ${new Date(this.timerEndTime).toLocaleTimeString()}`)
			
			this.showCountdown = true
			
			this.countdownInterval = setInterval(() => {
				this.updateCountdown()
			}, 1000)
			
			this.timerInterval = setTimeout(() => {
				console.log('⏰ Timer timeout triggered, calling autoStopRecording...')
				this.autoStopRecording()
			}, durationMs)
			
			this.updateCountdown()
			
			console.log('⏰ Timer started successfully')
		},
		
		updateCountdown() {
			if (!this.timerEndTime) {
				return
			}
			
			const remaining = Math.max(0, this.timerEndTime - Date.now())
			const minutes = Math.floor(remaining / 60000)
			const seconds = Math.floor((remaining % 60000) / 1000)
			
			this.countdownTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
			
		},
		
		clearTimer() {
			if (this.timerInterval) {
				clearTimeout(this.timerInterval)
				this.timerInterval = null
			}
			if (this.countdownInterval) {
				clearInterval(this.countdownInterval)
				this.countdownInterval = null
			}
			this.timerEndTime = null
			this.showCountdown = false
		},
		
		async autoStopRecording() {
			console.log('⏰ Timer expired, auto-stopping recording...')
			console.log('⏰ Current state:', {
				classStarted: this.classStarted,
				isRecording: this.isRecording,
				recordingMode: this.recordingMode
			})
			
			if (!this.classStarted) {
				console.warn('⏰ Class not started, skipping auto-stop')
				this.clearTimer()
				return
			}
			
			this.clearTimer()
			
			this.showNotification(`定时录制已结束（${this.timerDuration}分钟），正在停止...`, 'info')
			
			try {
				console.log('⏰ Calling stopClass...')
				await this.stopClass()
				console.log('⏰ stopClass completed successfully')
			} catch (error) {
				console.error('⏰ Error in autoStopRecording:', error)
				this.showNotification('自动停止时出错: ' + error.message, 'error')
				this.resetClassUI()
			}
		},
		
		toggleDropdown() {
			this.showStudentDropdown = !this.showStudentDropdown
		},
		
		selectStudent(id) {
			this.studentId = id
			this.validateStudentId()
		},
		
		async addStudentToHistory(studentId, options = {}) {
			const trimmedId = studentId.trim()
			
			if (!trimmedId) {
				throw new Error('学生ID不能为空')
			}
			
			const history = this.getStudentHistory()
			const filteredHistory = history.filter(item => item.id !== trimmedId)
			
			let studentName = options.presetName || null
			if (!options.skipFetch) {
				try {
					const fetchedName = await this.getStudentName(trimmedId)
					if (fetchedName) {
						studentName = fetchedName
					}
				} catch (error) {
					console.warn('Failed to fetch student name:', error)
				}
			}
			
			const customName = typeof options.customName === 'string' ? options.customName.trim() : null
			const manualEntry = typeof options.manualEntry === 'boolean' ? options.manualEntry : false
			
			// 确保所有数据都是基本类型，避免复杂对象
			const newStudent = {
				id: trimmedId,
				name: studentName ? String(studentName) : null,
				customName: customName ? String(customName) : null,
				manualEntry: Boolean(manualEntry),
				lastUsed: new Date().toISOString() // 使用ISO字符串格式确保兼容性
			}
			
			filteredHistory.unshift(newStudent)
			
			// 限制历史记录数量为20条
			const limitedHistory = filteredHistory.slice(0, 20)
			
			console.log('Saving student history:', JSON.stringify(limitedHistory, null, 2))
			this.saveStudentHistory(limitedHistory)
			this.studentHistory = limitedHistory
			return limitedHistory
		},
		
		getStudentHistory() {
			try {
				// 先尝试从内存中获取，如果不存在则从存储中读取
				if (this.studentHistory && this.studentHistory.length > 0) {
					return this.studentHistory
				}
				
				const history = uni.getStorageSync('studentHistory')
				console.log('Loaded student history from storage:', JSON.stringify(history, null, 2))
				
				// 确保返回的是数组
				if (history && Array.isArray(history)) {
					// 验证数据结构
					const validHistory = history.filter(item => 
						item && typeof item === 'object' && 
						typeof item.id === 'string' && item.id.trim()
					)
					return validHistory
				} else {
					console.warn('Invalid student history format, returning empty array')
					return []
				}
			} catch (e) {
				console.error('Failed to get student history:', e)
				return []
			}
		},
		
		saveStudentHistory(history) {
			try {
				// 验证输入数据
				if (!history || !Array.isArray(history)) {
					throw new Error('Invalid history data')
				}
				
				// 确保所有项都有id字段
				const validHistory = history.filter(item => 
					item && typeof item === 'object' && 
					typeof item.id === 'string' && item.id.trim()
				)
				
				// 使用异步存储API代替同步API，提高性能和兼容性
				uni.setStorageSync('studentHistory', validHistory)
				console.log('Student history saved successfully:', JSON.stringify(validHistory, null, 2))
				return true
			} catch (e) {
				console.error('Failed to save student history:', e)
				console.error('Error details:', {
					message: e.message,
					stack: e.stack,
					historyLength: history ? history.length : 'undefined',
					historySample: history ? JSON.stringify(history.slice(0, 3)) : 'undefined'
				})
				throw new Error('保存学生历史记录失败: ' + e.message)
			}
		},
		
		async getStudentName(studentId) {
			if (!studentId || studentId.trim().length === 0) {
				console.log(`getStudentName: Empty student ID, returning null`)
				return null
			}
			
			try {
				const encodedId = encodeURIComponent(studentId.trim())
				const apiUrl = `https://jsbgwdooqbgq.sealosbja.site/api/student/${encodedId}/name`
				
				console.log(`getStudentName: Fetching student name for ID: ${studentId}`)
				console.log(`getStudentName: API URL: ${apiUrl}`)
				
				const response = await uni.request({
					url: apiUrl,
					method: 'GET',
					header: {
						'Content-Type': 'application/json'
					}
				})
				
				console.log(`getStudentName: Response status: ${response.statusCode} for student ID: ${studentId}`)
				
				if (response.statusCode === 200 && response.data.success && response.data.name) {
					console.log(`getStudentName: Found student name: ${response.data.name} for ID: ${studentId}`)
					return response.data.name
				}
				
				console.log(`getStudentName: Student name not found for ID: ${studentId}, success: ${response.data?.success}, message: ${response.data?.message || 'Unknown'}`)
				return null
			} catch (error) {
				console.error(`getStudentName: Failed to fetch student name for ID ${studentId}:`, error)
				return null
			}
		},
		
		async fetchAllStudentNames() {
			const history = this.getStudentHistory()
			
			if (history.length === 0) {
				console.log('fetchAllStudentNames: No student history to fetch names for')
				return
			}
			
			console.log(`fetchAllStudentNames: Fetching names for ALL ${history.length} student IDs...`)
			console.log('fetchAllStudentNames: Student IDs:', history.map(item => item.id))
			
			const namePromises = history.map(async (item) => {
				if (item.manualEntry) {
					console.log(`fetchAllStudentNames: Skipping manual entry ${item.id}`)
					return { id: item.id, name: item.name }
				}
				try {
					console.log(`fetchAllStudentNames: Fetching name for ID: ${item.id}`)
					const name = await this.getStudentName(item.id)
					console.log(`fetchAllStudentNames: Got name for ID ${item.id}:`, name)
					return { id: item.id, name }
				} catch (error) {
					console.error(`fetchAllStudentNames: Error fetching name for ID ${item.id}:`, error)
					return { id: item.id, name: null }
				}
			})
			
			try {
				const results = await Promise.all(namePromises)
				console.log('fetchAllStudentNames: All API requests completed. Results:', results)
				
				const updatedHistory = history.map(item => {
					const result = results.find(r => r.id === item.id)
					if (result) {
						const updatedItem = { ...item, name: result.name }
						console.log(`fetchAllStudentNames: Updated item for ID ${item.id}:`, updatedItem)
						return updatedItem
					}
					console.log(`fetchAllStudentNames: No result found for ID ${item.id}, keeping original item`)
					return item
				})
				
				this.saveStudentHistory(updatedHistory)
				this.studentHistory = updatedHistory
				console.log('fetchAllStudentNames: Student history updated with fetched names')
			} catch (error) {
				console.error('fetchAllStudentNames: Failed to fetch student names:', error)
			}
		},
		
		clearStudentHistory() {
			uni.showModal({
				title: '确认',
				content: '确定要清空所有历史记录吗？',
				success: (res) => {
					if (res.confirm) {
						this.saveStudentHistory([])
						this.studentHistory = []
						this.showNotification('历史记录已清空', 'info')
					}
				}
			})
		},
		
		showAddStudentDialog() {
			this.showStudentDropdown = false
			this.studentIdInput = ''
			this.studentNameInput = ''
			this.addStudentModalVisible = true
		},

		async handleAddStudentConfirm() {
			const studentId = this.studentIdInput.trim()
			const studentName = this.studentNameInput.trim() || studentId
			if (!studentId) {
				this.showNotification('学生ID不能为空', 'error')
				return
			}
			if (/^[a-zA-Z0-9_-]+$/.test(studentId)) {
				try {
					await this.addStudentToHistory(studentId, {
						presetName: studentName,
						customName: studentName,
						skipFetch: true,
						manualEntry: true
					})
					this.showNotification('学生已添加到历史记录', 'success')
					this.addStudentModalVisible = false
				} catch (error) {
					console.error('Failed to add student to history:', error)
					this.showNotification('保存失败，请重试', 'error')
				}
			} else {
				this.showNotification('学生ID格式不正确', 'error')
			}
		},

		handleAddStudentCancel() {
			this.addStudentModalVisible = false
		},
		
		onLocationChange(e) {
			const index = e.detail.value
			this.locationIndex = index
			this.setLocationPreference(index)
		},
		
		async setLocationPreference(regionIndex) {
			try {
				const regionCodes = ['cn', 'eu', 'na']
				const regionCode = regionCodes[regionIndex] || 'cn'
				
				uni.setStorageSync('locationPreference', {
					regionCode: regionCode,
					regionIndex: regionIndex
				})
				
				this.showNotification('位置已更新', 'success')
			} catch (error) {
				console.error('Failed to set location preference:', error)
				this.showNotification('设置位置时出错', 'error')
			}
		},
		
		showLocationHelp() {
			this.showNotification('当前直传已支持中国和欧洲，北美桶尚未接入', 'info')
		},
		
		// 以下方法已不再使用，注释掉
		/*
		async getPresignedUrl(file, studentId, teacherId) {
			try {
				const response = await httpRequest.post('/api/cos-presigned-url', {
					fileName: file.name,
					fileType: file.type,
					studentId: studentId || 'unknown',
					teacherId: teacherId || 'unknown',
					bucketLocation: 'europe'  // 根据需要选择地区
				})
				
				console.log('获取预签名URL成功:', response.presignedUrl)
				// 构造并打印文件访问URL
				if (response.fileName) {
					const fileAccessUrl = `https://${cosConfig.COS_BUCKET_URL}/${response.fileName}`;
					console.log('文件访问URL:', fileAccessUrl);
				}
				return response
			} catch (error) {
				console.error('获取预签名URL错误:', error)
				throw error
			}
		},
		
		async uploadFileToCos(base64Data, presignedUrl, contentType) {
			try {
				// 将base64转换为ArrayBuffer
				const arrayBuffer = uni.base64ToArrayBuffer(base64Data)
				
				// 使用uni.request的PUT方式直接上传文件内容到预签名URL
				const uploadResult = await new Promise((resolve, reject) => {
					uni.request({
						url: presignedUrl,
						method: 'PUT',
						header: {
							'Content-Type': contentType,
							// 移除可能导致签名不匹配的额外头
						},
						data: repeatedArrayBuffer, // 发送ArrayBuffer格式的数据
						success: (res) => {
							resolve(res)
						},
						fail: (err) => {
							reject(err)
						}
					})
				})
				
				console.log('COS上传结果:', uploadResult)
				if (uploadResult.statusCode < 200 || uploadResult.statusCode >= 300) {
					throw new Error(`文件上传到COS失败，状态码: ${uploadResult.statusCode}，响应内容: ${uploadResult.data}`)
				}
				
				return true
			} catch (error) {
				console.error('上传到COS错误:', error)
				throw error
			}
		},
		*/
		
		async uploadAudioToCOS(audioPath, studentId, teacherId) {
			try {
				console.log('Uploading audio using new audio-part API...');
				
				// 检查文件路径是否有效
				if (!audioPath) {
					throw new Error('录音文件路径为空');
				}
				
				// 检查文件是否存在
				const fileExists = await new Promise((resolve) => {
					plus.io.resolveLocalFileSystemURL(audioPath, () => {
						resolve(true);
					}, () => {
						resolve(false);
					});
				});
				
				if (!fileExists) {
					throw new Error('录音文件不存在: ' + audioPath);
				}
				console.log('录音文件存在，准备上传');
				
				// 获取文件信息并根据扩展名确定MIME类型
				const fileInfo = await new Promise((resolve, reject) => {
					plus.io.resolveLocalFileSystemURL(audioPath, (entry) => {
						entry.file((file) => {
							// 根据文件扩展名确定正确的MIME类型
							let mimeType = 'audio/mpeg'; // 默认MP3
							const extension = entry.name.split('.').pop().toLowerCase();
							if (extension === 'webm') {
								mimeType = 'audio/webm';
							} else if (extension === 'wav') {
								mimeType = 'audio/wav';
							} else if (extension === 'ogg') {
								mimeType = 'audio/ogg';
							} else if (extension === 'mp4') {
								mimeType = 'audio/mp4';
							}
							
							resolve({
								name: entry.name,
								type: mimeType,
								path: audioPath,
								size: file.size
							});
						}, reject);
					}, reject);
				});
				
				// 使用FileChunkReader分块读取文件，避免大文件内存问题
				console.log('创建FileChunkReader实例，准备分块读取文件...');
				const chunkSize = 1 * 1024 * 1024; // 1MB分块大小（新API使用1MB）
				const fileReader = new FileChunkReader(audioPath, chunkSize, fileInfo.type);
				
				// 初始化文件读取器
				await fileReader.initialize();
				
				// 获取文件信息
				const readerFileInfo = fileReader.getFileInfo();
				console.log('FileChunkReader文件信息:', readerFileInfo);
				
				// 创建支持异步切片的模拟Blob对象
				const mockBlob = fileReader.createMockBlob();
				console.log('模拟Blob对象创建成功，类型:', mockBlob.type, '大小:', mockBlob.size, '字节');
				
				// 创建新的音频分片上传器实例
				const uploader = new AudioPartUploader(
					studentId,       // 学生ID
					teacherId,       // 老师ID
					mockBlob,        // 使用模拟Blob对象
					chunkSize        // 分块大小（1MB）
				);
				
				// 开始上传
				console.log('开始音频分片上传...');
				
				// 设置上传状态
				this.isUploading = true;
				this.uploadProgress = 0;
				this.uploadedChunks = 0;
				this.totalChunks = uploader.totalChunks;
				
				// 创建定时器定期检查上传进度
				const progressTimer = setInterval(() => {
					const uploadStatus = uploader.getUploadStatus();
					this.uploadProgress = uploadStatus.progress;
					this.uploadedChunks = uploadStatus.uploadedChunks;
					this.totalChunks = uploadStatus.totalChunks;
					console.log(`上传进度: ${this.uploadProgress}%`);
				}, 1000);
				
				let uploadResult;
				try {
					uploadResult = await uploader.startUpload();
					
					if (!uploadResult.success) {
						throw new Error('音频分片上传失败: ' + uploadResult.message);
					}
					
					console.log('所有分片上传完成！');
					console.log('上传结果:', uploadResult);
				} finally {
					// 清除定时器并更新上传状态
					clearInterval(progressTimer);
					this.isUploading = false;
					this.uploadProgress = 100; // 上传完成，进度设为100%
				}
				
				this.showNotification('音频上传成功', 'success');
				
				// 清理fileUrl中的空格和反引号
				const cleanFileUrl = (uploadResult.fileUrl || '').trim().replace(/^`|`$/g, '');
				return {
					url: cleanFileUrl || '/api/audio-part',
					fileName: uploadResult.taskName || uploadResult.taskId,
					fileUrl: cleanFileUrl
				};
			} catch (error) {
				console.error('Error uploading audio using new audio-part API:', error);
				throw error;
			}
		},
		

		

		
		async callMainPython(mode, action, studentId = null, teacherId = null) {
			try {
				console.log('DEBUG: callMainPython called with parameters:')
				console.log(`  mode: ${mode}`)
				console.log(`  action: ${action}`)
				console.log(`  studentId: ${studentId}`)
				console.log(`  teacherId: ${teacherId}`)
				console.log(`  teacherId type: ${typeof teacherId}`)
				
				if (action === 'start') {
					console.log('DEBUG: Starting class in frontend mode (no server required)')
					return {
						success: true,
						message: '课程已启动',
						mode: mode,
						studentId: studentId,
						teacherId: teacherId
					}
				} else if (action === 'stop') {
					console.log('DEBUG: Stopping class in frontend mode (no server required)')
					return {
						success: true,
						message: '课程已停止'
					}
				} else if (action === 'status') {
					return {
						success: true,
						isRunning: false,
						hasProcess: false,
						message: '前端模式 - 无服务器进程'
					}
				}
				
				throw new Error(`Unknown action: ${action}`)
			} catch (error) {
				console.error('Failed to call Star-System:', error)
				throw error
			}
		},
		
		handleLogout() {
			uni.removeStorageSync('nebulaSession')
			uni.removeStorageSync('authToken')
			
			this.showNotification('已退出登录', 'success')
			
			setTimeout(() => {
				uni.reLaunch({
					url: '/pages/login/login'
				})
			}, 1000)
		},
		
		showNotification(message, type = 'info') {
			this.notification = {
				show: true,
				message: message,
				type: type
			}
			
			setTimeout(() => {
				this.notification.show = false
			}, 3000)
		}
	}
}
</script>

<style scoped>
/* 自定义模态框遮罩层 */
.custom-modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 999;
}

/* 自定义模态框容器 */
.custom-modal {
    background-color: #fff;
    border-radius: 12px;
    padding: 20px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    animation: modalShow 0.3s ease-out;
    /* 添加最大宽度和左右边距，与屏幕保持间距 */
    max-width: calc(100% - 40px); /* 左右各留20px间距 */
    width: 100%;
    margin: 0 20px;
}

@keyframes modalShow {
    from {
        opacity: 0;
        transform: scale(0.9);
    }
    to {
        opacity: 1;
        transform: scale(1);
    }
}

/* 手动添加学生模态框样式 */
.modal-content {
    width: 100%;
}

/* 模态框头部 */
.modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
}

.modal-title {
    font-size: 20px;
    font-weight: 600;
    color: #000;
    margin: 0;
	width: 100%;
}

/* 关闭按钮 */
.close-btn {
    padding: 0;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: transparent;
    font-size: 24px;
    color: #999;
    cursor: pointer;
}

.close-btn:hover {
    color: #666;
}

/* 模态框副标题 */
.modal-subtitle {
    font-size: 14px;
    color: #666;
    margin-bottom: 24px;
    line-height: 1.5;
}

/* 表单项目 */
.form-item {
    margin-bottom: 20px;
}

.form-label {
    font-size: 14px;
    color: #333;
    margin-bottom: 8px;
    display: block;
    font-weight: 500;
}

/* 自定义输入框样式 */
.custom-input {
    width: 100%;
    height: 40px;
    border: 1px solid #1989fa;
    border-radius: 8px;
    padding: 0 16px;
    font-size: 14px;
    background-color: #f9f9f9;
    box-sizing: border-box;
    outline: none;
    transition: border-color 0.3s ease;
}

.custom-input:focus {
    border-color: #1989fa;
    background-color: #fff;
    box-shadow: 0 0 0 2px rgba(25, 137, 250, 0.1);
}

.custom-input.readonly {
    background-color: #f0f0f0;
    color: #666;
    cursor: not-allowed;
}

/* 表单提示文字 */
.form-hint {
    font-size: 12px;
    color: #999;
    margin-top: 6px;
    line-height: 1.4;
}

/* 模态框按钮区域 */
.modal-actions {
    display: flex;
    gap: 12px;
    margin-top: 30px;
}

/* 自定义按钮样式 */
.custom-btn {
    flex: 1;
    height: 44px;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 500;
    border: none;
    cursor: pointer;
    transition: all 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
}

.default-btn {
    background-color: #f5f5f5;
    color: #666;
}

.default-btn:hover {
    background-color: #e8e8e8;
}

.primary-btn {
    background-color: #1989fa;
    color: #fff;
}

.primary-btn:hover {
    background-color: #0e7ae6;
}

/* 清除默认的van-field样式 */
.custom-field {
    display: none;
}

.container {
    width: 100%;
    height: 100%;
    background: linear-gradient(135deg, #87CEEB 0%, #5DADE2 50%, #3498DB 100%);
    position: relative;
    display: flex;
    flex-direction: column;
    padding-left: env(safe-area-inset-left);
    padding-right: env(safe-area-inset-right);
    padding-bottom: env(safe-area-inset-bottom);
    box-sizing: border-box;
    overflow-y: hidden;
}

/* Header */
.header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 40px;
    position: relative;
    z-index: 10;
}

.app-title {
    font-size: 48px;
    font-weight: 700;
    color: white;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    font-style: italic;
    letter-spacing: -1px;
}

.logout-btn {
    padding: 12px 24px;
    background: rgba(255, 255, 255, 0.2);
    color: white;
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 20px;
    cursor: pointer;
    font-size: 14px;
    transition: all 0.3s ease;
    backdrop-filter: blur(10px);
    white-space: nowrap;
    text-align: center;
    display: inline-block;
    margin: 0;
}

.logout-btn:hover {
    background: rgba(255, 255, 255, 0.3);
    transform: translateY(-1px);
    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1);
}

/* Main Content */
.dashboard-content {
	height: 1;
    flex: 1;
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 20px;
    opacity: 0;
    transform: translateY(30px);
    animation: fadeInUp 1s ease 0.5s forwards;
}

.control-panel {
    background: rgba(255, 255, 255, 0.15);
    backdrop-filter: blur(15px);
    border-radius: 24px;
    padding: 35px 45px;
    width: 550px;
    text-align: center;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    position: relative;
}

.panel-title {
    font-size: 32px;
    font-weight: 600;
    color: white;
    margin-bottom: 28px;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

/* Recording Mode Section */
.recording-mode-section {
    margin-bottom: 20px;
}

.mode-toggle {
    display: flex;
    gap: 10px;
    justify-content: center;
    margin-bottom: 12px;
}

.mode-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 10px 16px;
    background: rgba(255, 255, 255, 0.15);
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 16px;
    color: rgba(255, 255, 255, 0.8);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    backdrop-filter: blur(10px);
}

.mode-btn:hover {
    background: rgba(255, 255, 255, 0.2);
    transform: translateY(-1px);
    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1);
}

.mode-btn.active {
    background: rgba(255, 255, 255, 0.95);
    color: #3498DB;
    border-color: rgba(255, 255, 255, 0.5);
    box-shadow: 0 4px 15px rgba(52, 152, 219, 0.3);
}

.mode-btn.active:hover {
    background: rgba(255, 255, 255, 1);
    box-shadow: 0 6px 20px rgba(52, 152, 219, 0.4);
}

.mode-btn svg {
    width: 16px;
    height: 16px;
    stroke: currentColor;
}

.mode-btn.active svg {
    stroke: #3498DB;
}

.mode-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    pointer-events: none;
}

/* Timer Duration Section */
.timer-duration-section {
    background: rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(10px);
    border-radius: 16px;
    padding: 12px 16px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    animation: slideDown 0.3s ease-out;
}

@keyframes slideDown {
    from {
        opacity: 0;
        transform: translateY(-10px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.duration-select-wrapper {
    display: flex;
    align-items: center;
    gap: 12px;
}

.duration-label {
    color: rgba(255, 255, 255, 0.9);
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    flex-shrink: 0;
}

.duration-select-container {
    flex: 1;
    display: flex;
    gap: 8px;
    align-items: center;
}

.duration-select {
    flex: 1;
    padding: 10px 14px;
    padding-right: 36px;
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 12px;
    color: #333;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    outline: none;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%233498DB' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 12px center;
    background-size: 12px 8px;
}

.duration-select:hover {
    background-color: rgba(255, 255, 255, 1);
    border-color: #3498DB;
    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.1);
}

.duration-select:focus {
    background-color: rgba(255, 255, 255, 1);
    border-color: #3498DB;
    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.2);
}

.duration-select:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    background-color: rgba(200, 200, 200, 0.3);
}

.custom-duration-input {
    flex: 1;
    padding: 10px 14px;
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 12px;
    color: #333;
    font-size: 14px;
    text-align: center;
    outline: none;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.custom-duration-input::placeholder {
    color: #999;
}

.custom-duration-input:focus {
    background: rgba(255, 255, 255, 1);
    border-color: #3498DB;
    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.2);
}

.custom-duration-input:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    background: rgba(200, 200, 200, 0.3);
}

/* Timer Countdown Display */
.timer-countdown {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 10px 16px;
    background: linear-gradient(135deg, rgba(231, 76, 60, 0.2), rgba(192, 57, 43, 0.2));
    border: 2px solid rgba(231, 76, 60, 0.4);
    border-radius: 16px;
    backdrop-filter: blur(10px);
    animation: pulseGlow 2s ease-in-out infinite;
    margin-top: 12px;
}

@keyframes pulseGlow {
    0%, 100% {
        box-shadow: 0 0 20px rgba(231, 76, 60, 0.3);
    }
    50% {
        box-shadow: 0 0 30px rgba(231, 76, 60, 0.5);
    }
}

.countdown-icon {
    font-size: 20px;
    animation: rotate 2s linear infinite;
}

@keyframes rotate {
    from {
        transform: rotate(0deg);
    }
    to {
        transform: rotate(360deg);
    }
}

.countdown-text {
    display: flex;
    align-items: center;
    gap: 8px;
}

.countdown-label {
    color: rgba(255, 255, 255, 0.8);
    font-size: 12px;
    font-weight: 400;
}

.countdown-time {
    color: white;
    font-size: 18px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: 1px;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

/* Student ID Section */
.student-id-section {
    margin-bottom: 20px;
}

.student-id-section .input-group {
    margin-bottom: 8px;
    position: relative;
    z-index: 1;
}

.student-id-section .input-group input {
    width: 100%;
    padding: 16px 20px;
    font-size: 16px;
    border: none;
    border-radius: 25px;
    background: rgba(255, 255, 255, 0.95);
    color: #333;
    outline: none;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: 
        0 2px 10px rgba(0, 0, 0, 0.08),
        0 1px 3px rgba(0, 0, 0, 0.05);
    text-align: center;
    backdrop-filter: blur(10px);
}

/* 当没有下拉按钮时的样式 */
.student-id-section .input-group:not(.input-group-with-dropdown) input {
    width: 100%;
    padding: 16px 20px;
    font-size: 16px;
    border: none;
    border-radius: 25px;
    background: rgba(255, 255, 255, 0.95);
    color: #333;
    outline: none;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: 
        0 2px 10px rgba(0, 0, 0, 0.08),
        0 1px 3px rgba(0, 0, 0, 0.05);
    text-align: center;
    backdrop-filter: blur(10px);
}

.student-id-section .input-group:not(.input-group-with-dropdown) input:focus {
    background: rgba(255, 255, 255, 1);
    box-shadow: 
        0 4px 20px rgba(0, 0, 0, 0.12),
        0 2px 8px rgba(0, 0, 0, 0.08),
        inset 0 1px 0 rgba(255, 255, 255, 0.8);
    transform: translateY(-1px);
}

.student-id-section .input-group input::placeholder {
    color: #999;
    font-weight: 300;
}


.student-id-section .input-group-with-dropdown.error {
    background: rgba(255, 235, 235, 0.95);
    box-shadow: 
        0 2px 10px rgba(231, 76, 60, 0.15),
        0 0 0 2px rgba(231, 76, 60, 0.2);
}

.student-id-section .input-group-with-dropdown.success {
    background: rgba(235, 255, 235, 0.95);
    box-shadow: 
        0 2px 10px rgba(39, 174, 96, 0.15),
        0 0 0 2px rgba(39, 174, 96, 0.2);
}

.student-id-section .input-group input.error {
    border: 2px solid #e74c3c;
    background: rgba(255, 235, 235, 0.9);
}

.student-id-section .input-group input.success {
    border: 2px solid #27ae60;
    background: rgba(235, 255, 235, 0.9);
}

.input-validation {
    font-size: 12px;
    margin-bottom: 8px;
    text-align: center;
    min-height: 16px;
    transition: all 0.3s ease;
}

.input-validation.error {
    color: #e74c3c;
    font-weight: 500;
}

.input-validation.success {
    color: #27ae60;
    font-weight: 500;
}

.student-id-section .input-group-with-dropdown:has(input:disabled) {
    background: rgba(200, 200, 200, 0.6);
    opacity: 0.7;
}

.student-id-section .input-group input:disabled {
    background: transparent;
    color: #666;
    cursor: not-allowed;
    transform: none;
}

.student-id-section .input-group input:disabled::placeholder {
    color: #999;
}

/* Dropdown Button and Menu - Apple Style */
.student-id-section .input-group-with-dropdown {
    position: relative;
    display: flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.95);
    border-radius: 25px;
    box-shadow: 
        0 2px 10px rgba(0, 0, 0, 0.08),
        0 1px 3px rgba(0, 0, 0, 0.05);
    backdrop-filter: blur(10px);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    overflow: hidden;
}

.student-id-section .input-group-with-dropdown:focus-within {
    background: rgba(255, 255, 255, 1);
    box-shadow: 
        0 4px 20px rgba(0, 0, 0, 0.12),
        0 2px 8px rgba(0, 0, 0, 0.08),
        inset 0 1px 0 rgba(255, 255, 255, 0.8);
    transform: translateY(-1px);
}

.student-id-section .input-group-with-dropdown input {
    flex: 1;
    padding: 16px 20px;
    padding-right: 12px;
    font-size: 16px;
    border: none;
    background: transparent;
    color: #333;
    outline: none;
    text-align: center;
}

.student-id-section .input-group-with-dropdown input::placeholder {
    color: #999;
    font-weight: 300;
}

.dropdown-btn {
    position: relative;
    width: 44px;
    height: 44px;
    border: none;
    background: transparent;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    z-index: 5;
    margin-right: 8px;
    border-radius: 12px;
    flex-shrink: 0;
}

.dropdown-btn::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    transform: translateY(-50%);
    width: 0.5px;
    height: 24px;
    background: rgba(0, 0, 0, 0.1);
    opacity: 0;
    transition: opacity 0.25s ease;
}

.dropdown-btn:hover::before {
    opacity: 1;
}

.dropdown-btn:hover {
    background: rgba(0, 0, 0, 0.03);
}

.dropdown-btn:active {
    background: rgba(0, 0, 0, 0.05);
    transform: scale(0.96);
}

.dropdown-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    pointer-events: none;
    background: rgba(255, 255, 255, 0.3);
}

.dropdown-btn:disabled:hover {
    transform: translateY(-50%);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.dropdown-icon {
    color: rgba(52, 152, 219, 0.7);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    width: 18px;
    height: 18px;
    font-size: 18px;
    line-height: 18px;
    text-align: center;
    display: block;
    pointer-events: none;
}

.dropdown-btn:hover .dropdown-icon {
    color: rgba(52, 152, 219, 0.9);
}

.dropdown-btn.active .dropdown-icon {
    transform: rotate(180deg);
    color: rgba(52, 152, 219, 1);
}

.dropdown-menu {
    position: absolute;
    top: calc(100% + 10px);
    left: 0;
    right: 0;
    background: rgba(255, 255, 255, 0.85);
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
    border-radius: 16px;
    box-shadow: 
        0 8px 32px rgba(0, 0, 0, 0.12),
        0 2px 8px rgba(0, 0, 0, 0.08),
        inset 0 1px 0 rgba(255, 255, 255, 0.6);
    border: 0.5px solid rgba(255, 255, 255, 0.5);
    max-height: 360px;
    overflow: hidden;
    z-index: 1000;
    animation: slideDownApple 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    transform-origin: top center;
}

.dropdown-menu.show {
    display: block;
}

@keyframes slideDownApple {
    from {
        opacity: 0;
        transform: translateY(-8px) scale(0.96);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

.dropdown-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 18px;
    border-bottom: 0.5px solid rgba(0, 0, 0, 0.08);
    background: rgba(255, 255, 255, 0.4);
    backdrop-filter: blur(10px);
}

.dropdown-title {
    font-size: 13px;
    font-weight: 600;
    color: rgba(0, 0, 0, 0.65);
    letter-spacing: -0.2px;
}

.dropdown-actions {
    display: flex;
    align-items: center;
    gap: 8px;
}

.add-history-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 6px 10px;
    border-radius: 8px;
    border: none;
    background: rgba(52, 152, 219, 0.12);
    color: rgba(41, 128, 185, 0.95);
    font-size: 12px;
    cursor: pointer;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.add-history-btn:hover {
    background: rgba(52, 152, 219, 0.18);
    color: rgba(41, 128, 185, 1);
    box-shadow: 0 4px 12px rgba(52, 152, 219, 0.2);
}

.add-history-btn:active {
    transform: scale(0.97);
}

.add-history-btn svg {
    width: 14px;
    height: 14px;
    pointer-events: none;
}

.clear-history-btn {
    width: 28px;
    height: 28px;
    border: none;
    background: transparent;
    color: rgba(231, 76, 60, 0.7);
    border-radius: 6px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    padding: 0;
    opacity: 0.7;
}

.clear-history-btn:hover {
    background: rgba(231, 76, 60, 0.1);
    color: rgba(231, 76, 60, 0.9);
    opacity: 1;
    transform: scale(1.05);
}

.clear-history-btn:active {
    transform: scale(0.95);
}

.clear-history-btn svg {
    width: 14px;
    height: 14px;
}

.dropdown-list {
    max-height: 260px;
    overflow-y: auto;
    padding: 4px 0;
}

.dropdown-list::-webkit-scrollbar {
    width: 5px;
}

.dropdown-list::-webkit-scrollbar-track {
    background: transparent;
}

.dropdown-list::-webkit-scrollbar-thumb {
    background: rgba(0, 0, 0, 0.15);
    border-radius: 10px;
    transition: background 0.2s ease;
}

.dropdown-list::-webkit-scrollbar-thumb:hover {
    background: rgba(0, 0, 0, 0.25);
}

.dropdown-item {
    padding: 11px 18px;
    cursor: pointer;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    display: flex;
    justify-content: space-between;
    align-items: center;
    position: relative;
    margin: 2px 6px;
    border-radius: 10px;
}

.dropdown-item::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    bottom: 0;
    background: rgba(52, 152, 219, 0.08);
    border-radius: 10px;
    opacity: 0;
    transition: opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    pointer-events: none;
}

.dropdown-item:hover::before {
    opacity: 1;
}

.dropdown-item:hover {
    background: rgba(52, 152, 219, 0.06);
}

.dropdown-item:active {
    transform: scale(0.98);
    background: rgba(52, 152, 219, 0.12);
}

/* 编辑删除按钮样式 */
.dropdown-item-content {
    flex: 1;
    overflow: hidden;
    padding-right: 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.student-name {
    font-weight: 500;
    color: #333;
    font-size: 14px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.student-id {
    font-size: 12px;
    color: #666;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.dropdown-item-actions {
    display: flex;
    gap: 6px;
    opacity: 0;
    transition: opacity 0.2s ease;
}

.dropdown-item:hover .dropdown-item-actions {
    opacity: 1;
}

.dropdown-action-btn {
    width: 28px;
    height: 28px;
    border: none;
    background: transparent;
    border-radius: 6px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    padding: 0;
}

.dropdown-action-btn:hover {
    transform: scale(1.1);
}

.dropdown-action-btn:active {
    transform: scale(0.95);
}

.edit-btn {
    color: #1989fa;
}

.edit-btn:hover {
    background: rgba(25, 137, 250, 0.1);
}

.delete-btn {
    color: #ff4d4f;
}

.delete-btn:hover {
    background: rgba(255, 77, 79, 0.1);
}

.dropdown-item .student-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
    position: relative;
    z-index: 1;
}

.dropdown-item .student-name {
    color: rgba(0, 0, 0, 0.85);
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.1px;
    word-break: break-all;
}

.dropdown-item .student-id {
    color: rgba(0, 0, 0, 0.45);
    font-size: 12px;
    font-weight: 400;
    margin-left: 0;
    opacity: 0.7;
}

.history-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease;
    z-index: 2;
}

.dropdown-item:hover .history-actions {
    opacity: 1;
    pointer-events: auto;
}

.history-actions button {
    width: 24px;
    height: 24px;
    display: flex;
    border: none;
    background: transparent;
    border-radius: 6px;
    cursor: pointer;
    align-items: center;
    justify-content: center;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    padding: 0;
    opacity: 0.7;
}

.history-actions button svg {
    width: 14px;
    height: 14px;
    pointer-events: none;
}

.name-editor-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    animation: nameEditorFadeIn 0.2s ease;
}

.name-editor-overlay.closing {
    animation: nameEditorFadeOut 0.2s ease forwards;
}

.name-editor-dialog {
    width: min(420px, calc(100% - 32px));
    background: #fff;
    border-radius: 18px;
    padding: 24px;
    box-shadow: 0 25px 60px rgba(15, 23, 42, 0.18);
    animation: nameEditorScaleIn 0.2s ease;
    display: flex;
    flex-direction: column;
    gap: 18px;
}

.name-editor-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
}

.name-editor-header h3 {
    margin: 0;
    font-size: 18px;
    color: rgba(0, 0, 0, 0.9);
}

.name-editor-header p {
    margin: 4px 0 0;
    font-size: 13px;
    color: rgba(0, 0, 0, 0.5);
}

.name-editor-close {
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.05);
    color: rgba(0, 0, 0, 0.6);
    font-size: 20px;
    cursor: pointer;
    transition: all 0.2s ease;
}

.name-editor-close:hover {
    background: rgba(0, 0, 0, 0.08);
    color: rgba(0, 0, 0, 0.8);
}

.name-editor-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.name-editor-body label {
    font-size: 13px;
    color: rgba(0, 0, 0, 0.45);
    letter-spacing: 0.2px;
}

.name-editor-id {
    background: rgba(52, 152, 219, 0.08);
    border-radius: 10px;
    padding: 10px 14px;
    font-size: 13px;
    color: rgba(0, 0, 0, 0.7);
    word-break: break-all;
}

.name-editor-input {
    border: 1px solid rgba(0, 0, 0, 0.08);
    border-radius: 12px;
    padding: 12px 14px;
    font-size: 14px;
    transition: border 0.2s ease, box-shadow 0.2s ease;
}

.name-editor-input:focus {
    outline: none;
    border-color: rgba(52, 152, 219, 0.5);
    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.12);
}

.name-editor-body small {
    color: rgba(0, 0, 0, 0.45);
    font-size: 12px;
}

.name-editor-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
}

.name-editor-btn {
    padding: 10px 18px;
    border-radius: 12px;
    border: none;
    font-size: 14px;
    cursor: pointer;
    transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}

.name-editor-btn:active {
    transform: scale(0.96);
}

.name-editor-btn.ghost {
    background: rgba(0, 0, 0, 0.05);
    color: rgba(0, 0, 0, 0.7);
}

.name-editor-btn.danger {
    background: rgba(231, 76, 60, 0.12);
    color: rgba(231, 76, 60, 0.9);
}

.name-editor-btn.primary {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: #fff;
    box-shadow: 0 10px 20px rgba(52, 152, 219, 0.25);
}

.name-editor-btn.primary:hover {
    box-shadow: 0 12px 25px rgba(52, 152, 219, 0.35);
}

.name-editor-btn.danger:hover {
    background: rgba(231, 76, 60, 0.18);
}

.name-editor-btn.ghost:hover {
    background: rgba(0, 0, 0, 0.08);
}

.add-student-dialog .name-editor-body {
    gap: 14px;
}

.add-student-dialog .form-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.add-student-hint {
    color: rgba(0, 0, 0, 0.45);
    font-size: 12px;
}

.add-student-error {
    color: #e74c3c;
    font-size: 12px;
    min-height: 16px;
}

@keyframes nameEditorFadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
}

@keyframes nameEditorFadeOut {
    from { opacity: 1; }
    to { opacity: 0; }
}

@keyframes nameEditorScaleIn {
    from {
        transform: translateY(8px) scale(0.98);
        opacity: 0;
    }
    to {
        transform: translateY(0) scale(1);
        opacity: 1;
    }
}

.dropdown-empty {
    padding: 32px 20px;
    text-align: center;
    color: rgba(0, 0, 0, 0.4);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
}

.dropdown-empty .empty-icon {
    color: rgba(0, 0, 0, 0.25);
    opacity: 0.6;
}

.dropdown-empty span {
    font-weight: 400;
    letter-spacing: -0.1px;
}

/* Control Buttons */
.control-buttons {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 35px;
    margin-bottom: 28px;
}

.record-button-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
}

.record-btn {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    border: 4px solid rgba(255, 255, 255, 0.8);
    background: rgba(255, 255, 255, 0.2);
    cursor: pointer;
    transition: all 0.3s ease;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
}

.record-btn:hover {
    transform: scale(1.05);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
}

.record-indicator {
    width: 24px;
    height: 24px;
    background: #e74c3c;
    border-radius: 50%;
    transition: all 0.3s ease;
}

.record-btn.recording .record-indicator {
    background: #e74c3c;
    border-radius: 4px;
    animation: pulse 1.5s infinite;
}

.record-btn.recording {
    border-color: #e74c3c;
    background: rgba(231, 76, 60, 0.1);
}

.record-label {
    color: white;
    font-size: 14px;
    opacity: 0.9;
}

.start-class-btn {
    padding: 16px 32px;
    background: linear-gradient(135deg, #3498DB, #2980B9);
    color: white;
    border: none;
    border-radius: 20px;
    font-size: 18px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.3s ease;
    box-shadow: 0 4px 15px rgba(52, 152, 219, 0.3);
    position: relative;
    min-width: 150px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
}

.start-class-btn:hover {
    background: linear-gradient(135deg, #2980B9, #1F4E79);
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(52, 152, 219, 0.4);
}

.start-class-btn:active {
    transform: translateY(0);
}

.start-class-btn.active {
    background: linear-gradient(135deg, #e74c3c, #c0392b);
    box-shadow: 0 4px 15px rgba(231, 76, 60, 0.3);
}

.start-class-btn.active:hover {
    background: linear-gradient(135deg, #c0392b, #a93226);
    box-shadow: 0 6px 20px rgba(231, 76, 60, 0.4);
}

.btn-loader {
    width: 16px;
    height: 16px;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-top: 2px solid white;
    border-radius: 50%;
    animation: spin 1s linear infinite;
}

/* Status Display */
.status-display {
    display: flex;
    justify-content: space-around;
    gap: 16px;
    padding: 16px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    overflow-x: auto;
    white-space: nowrap;
}

.status-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    flex: 1;
    min-width: 25%;
    max-width: 33.333%;
    text-align: center;
}

.status-label {
    color: rgba(255, 255, 255, 0.8);
    font-size: 14px;
    font-weight: 400;
}

.status-value {
    color: white;
    font-size: 16px;
    font-weight: 600;
}

/* Welcome Overlay */
.welcome-overlay {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: linear-gradient(135deg, #87CEEB 0%, #5DADE2 50%, #3498DB 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    animation: fadeOut 1s ease 2s forwards;
}

.welcome-content {
    text-align: center;
    color: white;
}

.welcome-content h2 {
    font-size: 48px;
    font-weight: 700;
    margin-bottom: 20px;
    font-style: italic;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    animation: slideInDown 1s ease;
}

.welcome-content p {
    font-size: 20px;
    opacity: 0.9;
    margin-bottom: 30px;
    animation: slideInUp 1s ease 0.3s both;
}

.welcome-loader {
    width: 40px;
    height: 40px;
    border: 3px solid rgba(255, 255, 255, 0.3);
    border-top: 3px solid white;
    border-radius: 50%;
    margin: 0 auto;
    animation: spin 1s linear infinite;
}

/* Animations */
@keyframes fadeInUp {
    from {
        opacity: 0;
        transform: translateY(30px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

@keyframes fadeOut {
    to {
        opacity: 0;
        pointer-events: none;
    }
}

@keyframes slideInDown {
    from {
        opacity: 0;
        transform: translateY(-50px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

@keyframes slideInUp {
    from {
        opacity: 0;
        transform: translateY(50px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

@keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
}

@keyframes pulse {
    0%, 100% { 
        opacity: 1;
        transform: scale(1);
    }
    50% { 
        opacity: 0.7;
        transform: scale(0.95);
    }
}

/* Processing Overlay Styles */
.processing-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(15, 23, 42, 0.95);
    backdrop-filter: blur(10px);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1001;
    animation: fadeIn 0.3s ease-out;
}

.processing-content {
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid rgba(59, 130, 246, 0.3);
    border-radius: 20px;
    padding: 40px;
    text-align: center;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
}

.processing-icon {
    margin-bottom: 20px;
}

.spinner {
    width: 60px;
    height: 60px;
    border: 4px solid rgba(59, 130, 246, 0.2);
    border-left: 4px solid #3b82f6;
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin: 0 auto;
}

@keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
}

.processing-content h2 {
    color: #f1f5f9;
    font-size: 1.8em;
    margin-bottom: 10px;
    font-weight: 600;
}

.processing-content p {
    color: #cbd5e1;
    font-size: 1.1em;
    margin-bottom: 30px;
    line-height: 1.5;
}

.processing-steps {
    display: flex;
    flex-direction: column;
    gap: 15px;
    margin-bottom: 30px;
}

.step {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 20px;
    background: rgba(51, 65, 85, 0.6);
    border-radius: 10px;
    border-left: 4px solid #64748b;
    transition: all 0.3s ease;
}

.step.active {
    border-left-color: #3b82f6;
    background: rgba(59, 130, 246, 0.1);
}

.step.completed {
    border-left-color: #10b981;
    background: rgba(16, 185, 129, 0.1);
}

.step-icon {
    font-size: 1.2em;
    min-width: 24px;
}

.step.active .step-icon {
    animation: pulse 2s infinite;
}

.step.completed .step-icon::before {
    content: "✅";
}

.step-text {
    color: #e2e8f0;
    font-size: 1em;
    font-weight: 500;
}

.processing-warning {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 15px;
    background: rgba(245, 158, 11, 0.1);
    border: 1px solid rgba(245, 158, 11, 0.3);
    border-radius: 10px;
    color: #fbbf24;
    font-size: 0.95em;
}

.warning-icon {
    font-size: 1.2em;
}

/* Success completion state */
.processing-overlay.success .processing-content {
    border-color: rgba(16, 185, 129, 0.5);
}

.processing-overlay.success .spinner {
    border-left-color: #10b981;
}

.processing-overlay.success .processing-warning {
    background: rgba(16, 185, 129, 0.1);
    border-color: rgba(16, 185, 129, 0.3);
    color: #34d399;
}

.processing-overlay.success .warning-icon::before {
    content: "🎉";
}

/* No data completion state */
.processing-overlay.no-data .processing-content {
    border-color: rgba(245, 158, 11, 0.5);
}

.processing-overlay.no-data .spinner {
    border-left-color: #f59e0b;
}

.processing-overlay.no-data .processing-warning {
    background: rgba(245, 158, 11, 0.1);
    border-color: rgba(245, 158, 11, 0.3);
    color: #fbbf24;
}

.processing-overlay.no-data .warning-icon::before {
    content: "ℹ️";
}

/* Responsive Design */
@media (max-width: 768px) {
    .header {
        padding: 15px 20px;
    }
    
    .app-title {
        font-size: 36px;
    }
    
    .control-panel {
        width: 90%;
        padding: 40px 30px;
    }
    
    .panel-title {
        font-size: 28px;
    }
    
    .mode-selection {
        gap: 30px;
    }
    
    .control-buttons {
        flex-direction: column;
        gap: 30px;
    }
    
    .welcome-content h2 {
        font-size: 36px;
    }
}

/* Page transition effects */
.page-transition-enter {
    opacity: 0;
    transform: translateX(100%);
}

.page-transition-enter-active {
    opacity: 1;
    transform: translateX(0);
    transition: all 0.5s ease-out;
}

.page-transition-exit {
    opacity: 1;
    transform: translateX(0);
}

.page-transition-exit-active {
    opacity: 0;
    transform: translateX(-100%);
    transition: all 0.5s ease-out;
}


/* 上传进度条样式 */
.progress-container {
    width: 100%;
    margin: 20px 0;
}

.progress-bar {
    width: 100%;
    height: 8px;
    background-color: rgba(59, 130, 246, 0.2);
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 8px;
}

.progress-fill {
    height: 100%;
    background-color: #3b82f6;
    border-radius: 4px;
    transition: width 0.3s ease;
}

.progress-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 14px;
    color: #94a3b8;
}

.progress-percentage {
    font-weight: 600;
    color: #3b82f6;
}

.progress-chunks {
    font-size: 12px;
    color: #64748b;
}

.custom-toast {
	position: fixed;
	top: 80px;
	left: 50%;
	transform: translateX(-50%);
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12px;
	padding: 16px 24px;
	border-radius: 30px;
	font-size: 16px;
	font-weight: 500;
	animation: slideDown 0.3s ease-out;
	z-index: 1000;
	min-width: 300px;
	max-width: 80%;
}

.custom-toast.success {
	background: rgba(39, 174, 96, 0.95);
	color: white;
	border: 1px solid rgba(39, 174, 96, 0.4);
	box-shadow: 0 4px 20px rgba(39, 174, 96, 0.3);
}

.custom-toast.error {
	background: rgba(231, 76, 60, 0.95);
	color: white;
	border: 1px solid rgba(231, 76, 60, 0.4);
	box-shadow: 0 4px 20px rgba(231, 76, 60, 0.3);
}

.custom-toast.info {
	background: rgba(52, 152, 219, 0.95);
	color: white;
	border: 1px solid rgba(52, 152, 219, 0.4);
	box-shadow: 0 4px 20px rgba(52, 152, 219, 0.3);
}

.toast-icon {
	font-size: 20px;
	font-weight: bold;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 24px;
	height: 24px;
}

.toast-text {
	flex: 1;
	text-align: center;
	line-height: 1.5;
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

</style>
