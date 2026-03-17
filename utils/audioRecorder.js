// Audio Recorder Module for Nebula (UniApp Compatible)
// Handles microphone recording using wxz-record UTS plugin

// 导入录音实时帧回调UTS插件
import { startRecord, stopRecord } from '@/uni_modules/wxz-record';

class AudioRecorder {
    constructor() {
        this.isRecording = false;
        this.currentChunkSize = 0;
        this.maxChunkSize = 1 * 1024 * 1024; // 1MB - 优化跨国网络上传
        this.onChunkReady = null;
        this.tempFilePath = null;
        this.platform = uni.getSystemInfoSync().platform;
        // 生成临时文件路径（在UniApp中，实际路径会在stop时更新）
        const timestamp = Date.now();
        this.tempFilePath = `_doc/uniapp_temp_${timestamp}/recorder/${timestamp}.${this.platform === 'ios' ? 'aac' : 'mp3'}`;
        this.chunkIndex = 0;
        this.audioBuffer = []; // 用于存储实时音频数据
        this.recordingDuration = 0; // 录音时长（毫秒）
        // 实际音频参数（从录音器返回）
        this.actualSampleRate = 16000;
        this.actualChannels = 1;
        this.actualBitsPerSample = 16;
    }

    /**
     * Request microphone permission
     * @returns {Promise<void>}
     */
    async requestMicrophonePermission() {
        try {
            // 检查uni.getSetting是否可用
            if (typeof uni.getSetting === 'function' && typeof uni.authorize === 'function') {
                const result = await uni.getSetting();
                
                if (result.authSetting && result.authSetting['scope.record']) {
                    // 已授权
                    console.log('✅ Microphone permission already granted');
                    return;
                }
                
                // 请求授权
                console.log('🔒 Requesting microphone permission...');
                const authorizeResult = await uni.authorize({
                    scope: 'scope.record'
                });
                
                console.log('✅ Microphone permission granted');
            } else {
                // 环境不支持uni.getSetting或uni.authorize，跳过权限检查
                console.log('⚠️ Environment doesn\'t support permission APIs, skipping check');
                // 在不支持权限API的环境中，直接返回成功
            }
        } catch (error) {
            console.error('Microphone permission check error:', error);
            
            // 非生产环境下，跳过权限检查以便测试
            console.log('⚠️ Permission check failed, but continuing for testing purposes');
            // 实际生产环境中应该抛出错误
            // throw new Error('无法访问麦克风。请检查权限设置。');
        }
    }

    /**
     * Start audio recording using wxz-record UTS plugin
     * @param {Function} onChunkReady - Callback function when a chunk is ready for upload
     * @returns {Promise<void>}
     */
    async startRecording(onChunkReady = null) {
        if (this.isRecording) {
            console.warn('⚠️ Recording already in progress');
            return;
        }

        try {
            console.log(`==================================`);
            console.log(`🎤 INITIATING AUDIO RECORDING (wxz-record plugin)`);
            console.log(`==================================`);
            
            // Request microphone permission
            await this.requestMicrophonePermission();
            
            // Set chunk ready callback
            this.onChunkReady = onChunkReady;
            
            // Get platform information
            this.platform = uni.getSystemInfoSync().platform;
            
            // Clear previous state
            this.audioBuffer = [];
            this.currentChunkSize = 0;
            this.chunkIndex = 0;
            this.recordingDuration = 0;
            
            console.log(`📋 Platform: ${this.platform}`);
            console.log(`📋 Recorder configuration:`);
            console.log(`   Format: PCM (raw audio)`);
            console.log(`   Sample Rate: 16000 Hz`);
            console.log(`   Channels: 1 (mono)`);
            console.log(`   Bitrate: 16 bits per sample`);
            console.log(`   Frame Size: 4096 bytes`);
            console.log(`   Chunk threshold: ${this.maxChunkSize} bytes (${this.maxChunkSize / 1024} KB)`);
            
            console.log(`==================================`);
            console.log(`🎬 RECORDING STARTED`);
            console.log(`==================================`);

            // 使用wxz-record插件开始录音
            startRecord({
                config: {
                    sampleRate: 16000,      // 采样率
                    channels: 1,            // 单声道
                    bitsPerSample: 16,      // 16位深
                    frameSize: 4096         // 每次回调的PCM数据大小
                },
                onFrame: (data) => {
                    // 实时接收PCM音频数据帧
                    let audioData = data;
                    let byteLength = 0;
                    
                    // 检查数据类型并进行转换
                    console.log('📦 接收到的数据类型:', typeof data, 'instanceof ArrayBuffer:', data instanceof ArrayBuffer, 'has byteBuffer:', !!data?.byteBuffer);
                    console.log('📦 数据结构:', JSON.stringify(data));
                    console.log(`📦 当前缓冲区状态: ${this.audioBuffer.length} 个音频帧, ${this.currentChunkSize} bytes`);
                    console.log(`📦 下一个分片阈值: ${this.maxChunkSize - this.currentChunkSize} bytes 剩余`);
                    
                    if (Array.isArray(data)) {
                        // 如果是普通数组，转换为Uint8Array
                        const uint8Array = new Uint8Array(data);
                        audioData = uint8Array.buffer; // 转换为ArrayBuffer
                        byteLength = uint8Array.byteLength;
                    } else if (data instanceof ArrayBuffer) {
                        // 如果已经是ArrayBuffer
                        byteLength = data.byteLength;
                    } else if (data instanceof Uint8Array) {
                        // 如果是Uint8Array
                        byteLength = data.byteLength;
                        audioData = data.buffer;
                    } else if (data?.byteBuffer?.hb) {
                        // 安卓端wxz-record返回的包装对象，需要从byteBuffer.hb提取二进制数据
                        console.log('📱 处理安卓端wxz-record包装对象');
                        // 将hb数组转换为ArrayBuffer
                        const uint8Array = new Uint8Array(data.byteBuffer.hb);
                        audioData = uint8Array.buffer;
                        byteLength = uint8Array.byteLength;
                    } else if (data?.data?.buffer) {
                        // 可能的另一种包装对象格式
                        console.log('📱 处理另一种安卓端包装对象');
                        const uint8Array = new Uint8Array(data.data.buffer);
                        audioData = uint8Array.buffer;
                        byteLength = uint8Array.byteLength;
                    } else if (typeof data === 'object' && data !== null && data.length > 0) {
                        // 处理类数组对象（wxz-record返回的格式）
                        console.log('📱 处理wxz-record返回的类数组对象');
                        // 将类数组对象转换为真正的数组
                        const arrayData = Array.from(data);
                        // 转换为Uint8Array
                        const uint8Array = new Uint8Array(arrayData);
                        audioData = uint8Array.buffer;
                        byteLength = uint8Array.byteLength;
                    } else {
                        // 未知类型，尝试获取byteLength或使用0
                        byteLength = data?.byteLength || 0;
                        console.log('❓ 未知数据类型，byteLength:', byteLength);
                    }
                    
                    console.log(`🎵 收到PCM音频帧: ${byteLength} bytes`);
                    
                    // 收集音频数据
                    if (audioData) {
                        this.audioBuffer.push(audioData);
                        this.currentChunkSize += byteLength;
                        
                        console.log(`📊 累计音频数据: ${this.currentChunkSize} bytes`);
                    } else {
                        console.error('❌ 接收到无效的音频数据，跳过处理');
                    }
                    
                    // 检查是否达到分片大小阈值
                    if (this.currentChunkSize >= this.maxChunkSize) {
                        console.log(`==================================`);
                        console.log(`🚨 达到分片阈值: ${this.currentChunkSize} bytes`);
                        
                        // 创建音频分片信息
                        const chunkInfo = {
                            size: this.currentChunkSize,
                            type: 'audio/pcm', // PCM原始音频格式
                            tempFilePath: this.tempFilePath,
                            isSimulated: false,
                            chunkIndex: this.chunkIndex++,
                            timestamp: Date.now(),
                            frameBuffer: [...this.audioBuffer], // 保存实际音频数据
                            // PCM音频参数，用于后端转换为WebM格式（使用实际参数）
                            pcmParams: {
                                sampleRate: this.actualSampleRate,
                                channels: this.actualChannels,
                                bitsPerSample: this.actualBitsPerSample
                            }
                        };

                        console.log(`📁 创建分片: ${chunkInfo.size} bytes, 类型: ${chunkInfo.type}`);
                        console.log(`🎯 分片音频参数 - 采样率: ${chunkInfo.pcmParams.sampleRate} Hz, 声道: ${chunkInfo.pcmParams.channels}, 位深: ${chunkInfo.pcmParams.bitsPerSample} bits`);

                        // 触发分片上传回调
                        if (this.onChunkReady) {
                            console.log(`📤 调用onChunkReady回调上传分片`);
                            this.onChunkReady(chunkInfo);
                        }
                        
                        // 重置缓冲区，确保可以正确接收下一批音频数据
                        this.audioBuffer = [];
                        this.currentChunkSize = 0;
                        console.log(`🔄 重置缓冲区，准备接收下一个分片`);
                        console.log(`🔄 重置后缓冲区大小: ${this.audioBuffer.length} 个音频帧`);
                        console.log(`🔄 重置后当前分片大小: ${this.currentChunkSize} bytes`);
                    }
                },
                success: (res) => {
                    console.log('Audio recording started with wxz-record plugin:', res);
                    // 保存实际的音频参数
                    if (res.sampleRate) {
                        this.actualSampleRate = res.sampleRate;
                        console.log(`✅ 实际采样率: ${this.actualSampleRate} Hz`);
                    }
                    if (res.channels) {
                        this.actualChannels = res.channels;
                        console.log(`✅ 实际声道数: ${this.actualChannels}`);
                    }
                    if (res.bitsPerSample) {
                        this.actualBitsPerSample = res.bitsPerSample;
                        console.log(`✅ 实际位深度: ${this.actualBitsPerSample} bits`);
                    }
                    console.log(`🎯 录音配置确认 - 采样率: ${this.actualSampleRate} Hz, 声道: ${this.actualChannels}, 位深: ${this.actualBitsPerSample} bits`);
                    this.isRecording = true;
                },
                fail: (err) => {
                    console.error('Failed to start recording:', err);
                    this.cleanup();
                    throw new Error('录制开始失败: ' + JSON.stringify(err));
                }
            });
        } catch (error) {
            console.error('Failed to start recording:', error);
            this.cleanup();
            throw error;
        }
    }



    /**
     * Start monitoring recording progress and create chunks
     */
    startChunkMonitoring() {
        console.log('🎯 开始分片监控');
        
        // 设置定时器，用于在录音结束时处理剩余数据
        this.chunkInterval = setInterval(() => {
            if (!this.isRecording) {
                clearInterval(this.chunkInterval);
                return;
            }
        }, 1000);
    }

    /**
     * Start simulation chunking when onFrameRecorded is not available
     */
    startSimulationChunking() {
        console.log('🎭 启动模拟分片机制');
        
        // 模拟每1秒产生一个数据块
        this.chunkInterval = setInterval(() => {
            if (!this.isRecording) {
                clearInterval(this.chunkInterval);
                return;
            }
            
            // 模拟数据块大小
            const simulatedChunkSize = Math.floor(Math.random() * 2048) + 512; // 512-2560 bytes
            this.currentChunkSize += simulatedChunkSize;
            
            console.log(`📊 模拟音频帧: ${simulatedChunkSize} bytes`);
            console.log(`📊 累计模拟数据: ${this.currentChunkSize} bytes`);
            
            // 检查是否达到分片大小阈值
            if (this.currentChunkSize >= this.maxChunkSize) {
                console.log(`==================================`);
                console.log(`🚨 达到分片阈值: ${this.currentChunkSize} bytes`);
                
                // 创建模拟分片信息
                const chunkInfo = {
                    size: this.currentChunkSize,
                    type: 'audio/' + (this.platform === 'ios' ? 'aac' : 'mp3'),
                    tempFilePath: this.tempFilePath,
                    isSimulated: true,
                    chunkIndex: this.chunkIndex++,
                    timestamp: Date.now()
                };
                
                console.log(`📁 创建模拟分片: ${chunkInfo.size} bytes, 类型: ${chunkInfo.type}`);
                
                // 触发分片上传回调
                if (this.onChunkReady) {
                    console.log(`📤 调用onChunkReady回调上传模拟分片`);
                    this.onChunkReady(chunkInfo);
                }
                
                // 重置缓冲区
                this.currentChunkSize = 0;
                console.log(`🔄 重置模拟缓冲区，准备接收下一个分片`);
            }
        }, 1000);
    }





    /**
     * Stop audio recording
     * @returns {Promise<string>} The temporary file path
     */
    async stopRecording() {
        if (!this.isRecording) {
            console.warn('⚠️ No active recording to stop');
            return null;
        }

        return new Promise((resolve, reject) => {
            try {
                console.log(`==================================`);
                console.log(`⏹️ STOPPING RECORDING`);
                console.log(`==================================`);
                
                // 使用wxz-record插件停止录音
                stopRecord({
                    success: (res) => {
                        console.log('录音停止成功', res);
                        console.log('录音时长:', res.duration, 'ms');
                        this.recordingDuration = res.duration;
                        this.isRecording = false;
                        
                        // 处理剩余的音频数据
                        if (this.currentChunkSize > 0) {
                            console.log(`==================================`);
                            console.log(`💼 处理剩余音频数据: ${this.currentChunkSize} bytes`);
                            
                            // 创建最后一个分片信息
                            const finalChunkInfo = {
                                size: this.currentChunkSize,
                                type: 'audio/pcm',
                                tempFilePath: this.tempFilePath,
                                isSimulated: false,
                                chunkIndex: this.chunkIndex++,
                                timestamp: Date.now(),
                                frameBuffer: [...this.audioBuffer],
                                isFinalChunk: true,
                                // PCM音频参数，用于后端转换为WebM格式（使用实际参数）
                                pcmParams: {
                                    sampleRate: this.actualSampleRate,
                                    channels: this.actualChannels,
                                    bitsPerSample: this.actualBitsPerSample
                                }
                            };
                            
                            // 验证frameBuffer内容
                            if (finalChunkInfo.frameBuffer && finalChunkInfo.frameBuffer.length > 0) {
                                console.log(`📦 最后分片包含 ${finalChunkInfo.frameBuffer.length} 个音频帧`);
                            } else {
                                console.error('❌ 最后分片的frameBuffer为空');
                            }

                            console.log(`📁 创建最后分片: ${finalChunkInfo.size} bytes, 类型: ${finalChunkInfo.type}`);
                            console.log(`🎯 最后分片音频参数 - 采样率: ${finalChunkInfo.pcmParams.sampleRate} Hz, 声道: ${finalChunkInfo.pcmParams.channels}, 位深: ${finalChunkInfo.pcmParams.bitsPerSample} bits`);

                            // 触发最后一个分片上传
                            if (this.onChunkReady) {
                                console.log(`📤 调用onChunkReady回调上传最后分片`);
                                this.onChunkReady(finalChunkInfo);
                            }
                        }
                        
                        // Clean up resources
                        this.cleanup();
                        
                        resolve(this.tempFilePath);
                    },
                    fail: (err) => {
                        console.error('录音停止失败', err);
                        this.isRecording = false;
                        this.cleanup();
                        reject(new Error('录制停止失败: ' + JSON.stringify(err)));
                    }
                });
            } catch (error) {
                console.error('Failed to stop recording:', error);
                this.isRecording = false;
                this.cleanup();
                reject(error);
            }
        });
    }

    /**
     * Cleanup resources
     */
    cleanup() {
        // Clear interval
        if (this.chunkInterval) {
            clearInterval(this.chunkInterval);
            this.chunkInterval = null;
        }
        
        // Reset state
        this.isRecording = false;
        this.audioChunks = [];
        this.currentChunkSize = 0;
        
        // 关闭屏幕唤醒
        uni.setKeepScreenOn({ keepScreenOn: false });
        
        console.log('🧹 Audio recorder resources cleaned up');
    }

    /**
     * Get current recording state
     * @returns {boolean}
     */
    getRecordingState() {
        return this.isRecording;
    }

    /**
     * Get current platform
     * @returns {string}
     */
    getPlatform() {
        return this.platform;
    }
}

// Export singleton instance
const audioRecorder = new AudioRecorder();
export default audioRecorder;

