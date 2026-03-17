// 导入HTTP请求工具
import request from '../http/request.js';

/**
 * 初始化COS音频上传MB任务
 * @param {Object} payload - 初始化参数
 * @param {string} payload.teacherId - 教师ID
 * @param {string} payload.studentId - 学生ID
 * @param {number} payload.timestamp - 时间戳（秒）
 * @param {string} payload.region - COS区域（必填）
 * @param {string} payload.bucket - COS存储桶名称（可选）
 * @returns {Promise} - 初始化结果
 */
function initCosAudioUploadMb(payload) {
    if (!payload || !payload.teacherId || !payload.studentId || payload.timestamp === undefined || !payload.region) {
        return Promise.reject({
            message: 'teacherId、studentId、timestamp、region为必填项',
            status: 400
        });
    }

    const params = {
        teacherId: payload.teacherId,
        studentId: payload.studentId,
        timestamp: payload.timestamp,
        region: payload.region,
        bucket: payload.bucket
    };

    return request.post('/api/cos-audio-upload-mb/init', params, {
        headers: {
            'Content-Type': 'application/json'
        },
        timeout: 60000
    });
}

/**
 * 获取认证Token
 * @returns {string|null} - 认证Token
 */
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

/**
 * 上传COS音频分片（兼容模拟分片和实际分片）
 * @param {Object} payload - 分片上传参数
 * @param {Object} payload.chunk - 分片数据对象
 * @param {string} payload.chunk.tempFilePath - 临时文件路径
 * @param {number} payload.chunk.size - 文件大小
 * @param {string} payload.chunk.type - 文件类型
 * @param {boolean} payload.chunk.isSimulated - 是否为模拟分片
 * @param {string} payload.taskId - 任务ID
 * @param {string} payload.taskName - 任务名称
 * @param {number} payload.chunkNumber - 分片编号（从0开始）
 * @param {boolean} payload.isLastChunk - 是否为最后一个分片
 * @param {number} payload.totalChunks - 总分片数（可选）
 * @returns {Promise} - 分片上传结果
 */
async function uploadCosAudioChunk(payload) {
    if (!payload || !payload.chunk || !payload.taskId || !payload.taskName || payload.chunkNumber === undefined) {
        return Promise.reject({
            message: 'chunk、taskId、taskName、chunkNumber为必填项',
            status: 400
        });
    }

    // 获取认证Token
    const token = getAuthToken();
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    // 准备分片上传参数
    const chunkParams = {
        taskId: payload.taskId,
        taskName: payload.taskName,
        chunkNumber: payload.chunkNumber,
        isLastChunk: payload.isLastChunk === true
    };

    // 检查是否包含实际音频帧数据
    if (payload.chunk.frameBuffer && Array.isArray(payload.chunk.frameBuffer)) {
        console.log('=== 处理实际音频帧数据分片上传 ===');
        
        // 合并所有音频帧数据
        console.log(`📦 合并 ${payload.chunk.frameBuffer.length} 个音频帧`);
        
        // 验证每个音频帧的有效性
        const validBuffers = payload.chunk.frameBuffer.filter(buffer => {
            // 检查是否为有效的类ArrayBuffer对象（兼容UTS ArrayBuffer）
            if (!buffer) {
                console.error('❌ 无效的音频帧数据: null或undefined');
                return false;
            }

            // 检查是否有byteLength属性（ArrayBuffer的特征）
            if (typeof buffer.byteLength !== 'number' || buffer.byteLength === 0) {
                console.error('❌ 无效的音频帧数据，byteLength:', buffer.byteLength);
                return false;
            }

            return true;
        });
        
        if (validBuffers.length === 0) {
            console.error('❌ 没有有效的音频帧数据可以合并');
            throw new Error('没有有效的音频帧数据');
        }
        
        // 计算总大小并合并
        const totalSize = validBuffers.reduce((sum, buffer) => sum + buffer.byteLength, 0);
        const combinedBuffer = new ArrayBuffer(totalSize);
        const combinedView = new Uint8Array(combinedBuffer);
        
        let offset = 0;
        validBuffers.forEach((buffer, index) => {
            try {
                // 尝试创建Uint8Array视图（兼容UTS ArrayBuffer）
                const view = new Uint8Array(buffer);
                combinedView.set(view, offset);
                offset += buffer.byteLength;
                console.log(`📦 合并音频帧 ${index + 1}/${validBuffers.length}: ${buffer.byteLength} bytes`);
            } catch (error) {
                console.error(`❌ 合并音频帧 ${index + 1} 失败:`, error);
            }
        });
        
        console.log(`📦 合并完成，总大小: ${combinedBuffer.byteLength} bytes`);
        
        // 检查环境和API可用性
        try {
            // 检查是否存在uni对象
            if (typeof uni !== 'undefined') {
                // 检查是否支持uni.uploadFile
                if (typeof uni.uploadFile === 'function') {
                    console.log('=== 环境检测：uni.uploadFile可用，使用原生平台上传方式 ===');
                    
                    // 检查是否支持uni.writeFile
                    if (typeof uni.writeFile === 'function') {
                        console.log('=== 环境检测：uni.writeFile可用，使用文件上传方式 ===');
                        
                        // 创建临时文件路径
                        const timestamp = Date.now();
                        const tempFilePath = `_doc/uniapp_temp_${timestamp}/recorder/chunk_${payload.chunkNumber}_${timestamp}.pcm`;
                        
                        return new Promise((resolve, reject) => {
                            // 使用文件系统管理器直接写入二进制数据（更可靠）
                            const fs = uni.getFileSystemManager();

                            console.log(`📝 准备写入二进制数据，大小: ${combinedBuffer.byteLength} bytes`);

                            // 将ArrayBuffer转换为Uint8Array（某些平台需要）
                            const uint8Array = new Uint8Array(combinedBuffer);

                            fs.writeFile({
                                filePath: tempFilePath,
                                data: combinedBuffer, // 直接使用ArrayBuffer
                                success: () => {
                                    console.log(`✅ 文件写入成功: ${tempFilePath}`);
                                    // 使用uni.uploadFile上传临时文件，自动使用multipart/form-data格式
                                    // 构建包含查询参数的完整URL
                                    const queryString = `taskId=${encodeURIComponent(payload.taskId)}&taskName=${encodeURIComponent(payload.taskName)}&isLastChunk=${payload.isLastChunk === true ? 'true' : 'false'}`;
                                    
                                    const uploadParams = {
                                        url: `/api/cos-audio-upload-mb/chunk?${queryString}`,
                                        filePath: tempFilePath,
                                        name: 'chunk',
                                        header: headers,
                                        timeout: 300000, // 增加到5分钟以应对跨国网络延迟
                                        formData: {
                                            chunkNumber: payload.chunkNumber,
                                            // PCM音频参数，用于后端转换为WebM格式
                                            sampleRate: payload.chunk.pcmParams?.sampleRate || 16000,
                                            channels: payload.chunk.pcmParams?.channels || 1,
                                            bitsPerSample: payload.chunk.pcmParams?.bitsPerSample || 16
                                        },
                                        success: (uploadRes) => {
                                            // 添加详细日志
                                            console.log(`📤 上传参数 - 采样率: ${payload.chunk.pcmParams?.sampleRate}, 声道: ${payload.chunk.pcmParams?.channels}, 位深: ${payload.chunk.pcmParams?.bitsPerSample}`);
                                            try {
                                                // 解析响应数据
                                                const responseData = JSON.parse(uploadRes.data);
                                                console.log('=== 实际音频帧数据分片上传成功 ===', responseData);
                                                
                                                if (uploadRes.statusCode === 200) {
                                                    resolve(responseData);
                                                } else {
                                                    reject({
                                                        message: responseData.message || `分片上传失败，状态码：${uploadRes.statusCode}`,
                                                        status: uploadRes.statusCode,
                                                        data: responseData
                                                    });
                                                }
                                            } catch (parseError) {
                                                reject({
                                                    message: '响应数据解析失败',
                                                    status: uploadRes.statusCode,
                                                    data: uploadRes.data
                                                });
                                            }
                                        },
                                        fail: (err) => {
                                            console.error('=== 实际音频帧数据分片上传失败 ===', err);
                                            reject({
                                                message: err.errMsg || '分片上传失败',
                                                status: null,
                                                data: null
                                            });
                                        },
                                        complete: () => {
                                            console.log('=== 实际音频帧数据分片上传请求完成 ===');
                                            // 清理临时文件
                                            if (typeof uni.removeFile === 'function') {
                                                uni.removeFile({ filePath: tempFilePath });
                                            }
                                        }
                                    };

                                    // 执行上传
                                    console.log('=== 开始实际音频帧数据分片上传 ===', uploadParams);
                                    uni.uploadFile(uploadParams);
                                },
                                fail: (err) => {
                                    console.error('=== 写入临时文件失败 ===', err);
                                    reject({
                                        message: '写入临时文件失败',
                                        status: null,
                                        data: null
                                    });
                                }
                            });
                        });
                    } else {
                        console.log('=== 环境检测：uni.writeFile不可用，使用request.put上传数据 ===');
                        
                        // 将ArrayBuffer转换为Base64字符串
                        function arrayBufferToBase64(buffer) {
                            let binary = '';
                            const bytes = new Uint8Array(buffer);
                            const len = bytes.byteLength;
                            for (let i = 0; i < len; i++) {
                                binary += String.fromCharCode(bytes[i]);
                            }
                            // 检查环境是否支持btoa
                            if (typeof btoa !== 'undefined') {
                                return btoa(binary);
                            } else {
                                // 如果不支持btoa，使用替代实现
                                const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
                                let base64 = '';
                                let i = 0;
                                while (i < len) {
                                    const a = bytes[i++];
                                    const b = bytes[i++];
                                    const c = bytes[i++];
                                    const encA = a >> 2;
                                    const encB = ((a & 3) << 4) | (b >> 4);
                                    const encC = isNaN(b) ? 64 : ((b & 15) << 2) | (c >> 6);
                                    const encD = isNaN(c) ? 64 : c & 63;
                                    base64 += chars.charAt(encA) + chars.charAt(encB) + chars.charAt(encC) + chars.charAt(encD);
                                }
                                return base64;
                            }
                        }
                        
                        // 准备上传数据，确保参数名与服务器期望的一致
                        const uploadData = {
                            chunkNumber: payload.chunkNumber,
                            chunk: arrayBufferToBase64(combinedBuffer), // 将二进制数据转换为Base64字符串
                            // PCM音频参数，用于后端转换为WebM格式
                            sampleRate: payload.chunk.pcmParams?.sampleRate || 16000,
                            channels: payload.chunk.pcmParams?.channels || 1,
                            bitsPerSample: payload.chunk.pcmParams?.bitsPerSample || 16
                        };
                        
                        console.log('=== 准备上传数据 ===');
                        console.log('chunkNumber:', uploadData.chunkNumber);
                        console.log('chunk大小:', combinedBuffer.byteLength);
                        console.log('包含chunk数据:', !!uploadData.chunk);
                        console.log('📤 上传参数 - 采样率:', uploadData.sampleRate, ', 声道:', uploadData.channels, ', 位深:', uploadData.bitsPerSample);
                        
                        // 将taskId、taskName和isLastChunk作为查询参数传递
                        const queryParams = {
                            taskId: payload.taskId,
                            taskName: payload.taskName,
                            isLastChunk: payload.isLastChunk === true
                        };
                        
                        console.log('=== 准备查询参数 ===');
                        console.log('包含taskId:', !!queryParams.taskId);
                        console.log('包含taskName:', !!queryParams.taskName);
                        console.log('isLastChunk:', queryParams.isLastChunk);
                        
                        // 使用项目统一的HTTP请求模块，将taskId、taskName和isLastChunk作为查询参数
                        return request.put('/api/cos-audio-upload-mb/chunk', uploadData, {
                            timeout: 300000, // 增加到5分钟以应对跨国网络延迟
                            params: queryParams
                        });
                    }
                } else {
                    console.error('=== 环境检测：不支持uni.uploadFile，无法上传音频数据 ===');
                    throw new Error('当前环境不支持必要的上传API');
                }
            } else {
                console.error('=== 环境检测：不支持uni对象，无法上传音频数据 ===');
                throw new Error('当前环境不支持必要的上传API');
            }
        } catch (error) {
            console.error('=== 上传环境检测或执行失败 ===', error);
            throw error;
        }
    }

    // 检查是否为模拟分片
    if (payload.chunk.isSimulated) {
        // 不再支持模拟分片上传，所有上传必须使用实际音频数据
        console.error('=== 不再支持模拟分片上传，使用实际音频数据上传 ===');
        return Promise.reject({
            message: '不再支持模拟分片上传，请提供实际音频数据',
            status: 400
        });
    }

    // 检查临时文件路径是否存在
    if (!payload.chunk.tempFilePath) {
        return Promise.reject({
            message: 'chunk必须包含tempFilePath属性',
            status: 400
        });
    }

    return new Promise((resolve, reject) => {
        // 构建包含查询参数的完整URL
        const queryString = `taskId=${encodeURIComponent(payload.taskId)}&taskName=${encodeURIComponent(payload.taskName)}&isLastChunk=${payload.isLastChunk === true ? 'true' : 'false'}`;
        
        // 准备上传参数
        const uploadParams = {
            url: `/api/cos-audio-upload-mb/chunk?${queryString}`,
            filePath: payload.chunk.tempFilePath,
            name: 'chunk',
            header: headers,
            timeout: 300000, // 增加到5分钟以应对跨国网络延迟
            formData: {
                chunkNumber: payload.chunkNumber,
                // PCM音频参数，用于后端转换为WebM格式
                sampleRate: payload.chunk.pcmParams?.sampleRate || 16000,
                channels: payload.chunk.pcmParams?.channels || 1,
                bitsPerSample: payload.chunk.pcmParams?.bitsPerSample || 16
            },
            success: (uploadRes) => {
                try {
                    // 解析响应数据
                    const responseData = JSON.parse(uploadRes.data);
                    console.log('=== 分片上传响应 ===', responseData);
                    
                    if (uploadRes.statusCode === 200) {
                        resolve(responseData);
                    } else {
                        reject({
                            message: responseData.message || `分片上传失败，状态码：${uploadRes.statusCode}`,
                            status: uploadRes.statusCode,
                            data: responseData
                        });
                    }
                } catch (parseError) {
                    reject({
                        message: '响应数据解析失败',
                        status: uploadRes.statusCode,
                        data: uploadRes.data
                    });
                }
            },
            fail: (err) => {
                console.error('=== 分片上传失败 ===', err);
                reject({
                    message: err.errMsg || '分片上传失败',
                    status: null,
                    data: null
                });
            },
            complete: () => {
                console.log('=== 分片上传请求完成 ===');
            }
        };

        // 添加可选参数
        if (payload.totalChunks !== undefined) {
            uploadParams.formData.totalChunks = payload.totalChunks;
        }

        // 执行上传
        console.log('=== 开始分片上传 ===', uploadParams);
        uni.uploadFile(uploadParams);
    });
}

export default {
    initCosAudioUploadMb,
    uploadCosAudioChunk
};
