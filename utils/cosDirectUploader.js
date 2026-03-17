// COS Direct Uploader Module for Nebula
// Uses STS temporary credentials to upload large files directly to COS
import COS from 'cos-js-sdk-v5';
import api from '../api';
import cosConfig from '../cos_config';

class COSDirectUploader {
  constructor(studentId, teacherId, fileOrPath, options = {}) {
    this.studentId = studentId;
    this.teacherId = teacherId;
    
    // 处理文件或文件路径
    if (typeof fileOrPath === 'string') {
      // 文件路径
      this.filePath = fileOrPath;
      this.fileName = options.fileName || `audio_${Date.now()}.mp3`;
      this.fileSize = options.fileSize || 0;
      this.isFilePath = true;
    } else {
      // 文件对象
      this.file = fileOrPath;
      this.fileName = fileOrPath.name || `audio_${Date.now()}.mp3`;
      this.fileSize = fileOrPath.size || 0;
      this.isFilePath = false;
    }
    
    // 配置选项
    this.options = {
      chunkSize: options.chunkSize || 4 * 1024 * 1024, // 默认4MB分片
      region: options.region || cosConfig.COS_REGION,
      bucket: options.bucket || cosConfig.COS_BUCKET,
      timeout: options.timeout || 600000, // 默认10分钟超时
      fileType: options.fileType || 'audio/mpeg', // 默认音频类型
      onProgress: options.onProgress || (() => {}),
      onSuccess: options.onSuccess || (() => {}),
      onError: options.onError || (() => {})
    };
    
    // 上传状态
    this.isUploading = false;
    this.isPaused = false;
    this.progress = 0;
    this.uploadTask = null;
    this.stsCredentials = null;
    this.cosClient = null;
    
    // 上传结果
    this.uploadResult = null;
  }
  
  /**
   * 初始化上传：获取STS临时密钥并创建COS客户端
   */
  async initUpload() {
    try {
      console.log('=== 初始化COS直接上传 ===');
      console.log('当前COS区域:', this.options.region);
      console.log('当前COS存储桶:', this.options.bucket);
      
      // 1. 获取STS临时密钥
      const stsResponse = await api.stsCredentials.getStsCredentials({
        region: this.options.region,
        student_id: this.studentId,
        teacher_id: this.teacherId, // 后端API实际要求的参数
        duration_seconds: 1800 // 30分钟有效期
      });
      
      if (!stsResponse.success || !stsResponse.credentials) {
        throw new Error('获取临时密钥失败: ' + (stsResponse.message || '未知错误'));
      }
      
      this.stsCredentials = stsResponse.credentials;
      console.log('✅ 成功获取STS临时密钥');
      console.log('临时密钥有效期:', stsResponse.credentials.expiredTime);
      console.log('允许上传路径:', stsResponse.allow_prefix);
      
      // 2. 创建COS客户端实例
      this.cosClient = new COS({
        SecretId: this.stsCredentials.tmpSecretId,
        SecretKey: this.stsCredentials.tmpSecretKey,
        XCosSecurityToken: this.stsCredentials.sessionToken,
        Timeout: this.options.timeout
      });
      
      console.log('✅ COS客户端初始化成功');
      
      // 3. 构建上传路径
      this.uploadPath = `${stsResponse.allow_prefix.replace('/*', '')}/${Date.now()}_${this.fileName}`;
      console.log('上传路径:', this.uploadPath);
      
      return { success: true, stsResponse };
    } catch (error) {
      console.error('❌ 初始化上传失败:', error);
      throw error;
    }
  }
  
  /**
   * 直接上传文件到COS
   */
  async startUpload() {
    if (this.isUploading) {
      console.warn('上传已经在进行中');
      return;
    }
    
    try {
      // 验证文件或路径是否有效
      if (this.isFilePath && !this.filePath) {
        throw new Error('文件路径无效');
      }
      if (!this.isFilePath && !this.file) {
        throw new Error('文件对象无效');
      }
      
      this.isUploading = true;
      this.isPaused = false;
      this.progress = 0;
      
      // 1. 初始化上传
      await this.initUpload();
      
      // 2. 根据输入类型选择上传方式
      if (this.isFilePath) {
        console.log('=== 使用文件路径上传模式 ===');
        this.uploadResult = await this.uploadFileByPath(this.filePath);
      } else {
        console.log('=== 使用文件对象上传模式 ===');
        
        // 开始上传文件
        console.log('=== 开始直接上传到COS ===');
        console.log('文件名:', this.fileName);
        console.log('文件大小:', this.fileSize, '字节');
        console.log('分片大小:', this.options.chunkSize, '字节');
        
        // 使用腾讯云COS SDK的高级上传接口
        this.uploadResult = await new Promise((resolve, reject) => {
          this.cosClient.putObject({
            Bucket: this.options.bucket,
            Region: this.options.region,
            Key: this.uploadPath,
            Body: this.file,
            ContentType: this.options.fileType,
            ChunkSize: this.options.chunkSize,
            SliceSize: this.options.chunkSize,
            onProgress: (progressData) => {
              // 计算上传进度百分比
              const progress = Math.round((progressData.loaded / progressData.total) * 100);
              this.progress = progress;
              
              // 调用进度回调
              this.options.onProgress({
                progress: progress,
                loaded: progressData.loaded,
                total: progressData.total,
                speed: progressData.speed
              });
              
              console.log(`上传进度: ${progress}%`);
            },
            onTaskReady: (taskId) => {
              this.uploadTask = taskId;
              console.log('上传任务ID:', taskId);
            }
          }, (err, data) => {
            if (err) {
              console.error('❌ 上传失败:', err);
              this.options.onError(err);
              reject(err);
            } else {
              console.log('✅ 上传成功:', data);
              
              // 构建返回结果
              const result = {
                success: true,
                data: data,
                fileName: this.fileName,
                fileUrl: `https://${this.options.bucket}.cos.${this.options.region}.myqcloud.com/${this.uploadPath}`,
                key: this.uploadPath,
                bucket: this.options.bucket,
                region: this.options.region
              };
              
              this.options.onSuccess(result);
              resolve(result);
            }
          });
        });
      }
      
      this.isUploading = false;
      this.progress = 100;
      
      console.log('=== 上传完成 ===');
      console.log('文件URL:', this.uploadResult.fileUrl);
      
      return this.uploadResult;
    } catch (error) {
      console.error('❌ 上传过程中发生错误:', error);
      this.isUploading = false;
      this.options.onError(error);
      throw error;
    }
  }
  
  /**
   * 暂停上传
   */
  pauseUpload() {
    if (this.uploadTask && this.cosClient) {
      this.cosClient.abortTask(this.uploadTask);
      this.isUploading = false;
      this.isPaused = true;
      console.log('上传已暂停');
      return true;
    }
    return false;
  }
  
  /**
   * 取消上传
   */
  cancelUpload() {
    const result = this.pauseUpload();
    if (result) {
      this.progress = 0;
      this.uploadTask = null;
      console.log('上传已取消');
    }
    return result;
  }
  
  /**
   * 恢复上传
   */
  resumeUpload() {
    if (this.isPaused) {
      this.isPaused = false;
      return this.startUpload();
    }
    return Promise.resolve(this.uploadResult);
  }
  
  /**
   * 通过文件路径上传文件
   * @param {string} filePath - 文件路径
   * @returns {Promise} - 上传结果
   */
  async uploadFileByPath(filePath) {
    try {
      // 开始上传文件
      console.log('=== 开始上传文件内容到COS ===');
      console.log('文件名:', this.fileName);
      console.log('文件大小:', this.fileSize, ' 字节');
      
      // 使用腾讯云COS SDK的uploadFile方法，由SDK处理签名
      return await new Promise((resolve, reject) => {
        // 重新创建一个配置了getAuthorization的COS客户端
        const cos = new COS({
          getAuthorization: (options, callback) => {
            // 直接使用获取到的临时密钥
            callback({
              TmpSecretId: this.stsCredentials.tmpSecretId,
              TmpSecretKey: this.stsCredentials.tmpSecretKey,
              SecurityToken: this.stsCredentials.sessionToken,
              StartTime: Math.floor(Date.now() / 1000),
              ExpiredTime: this.stsCredentials.expiredTime
            });
          }
        });
        
        // 使用COS SDK的uploadFile方法，直接传递文件路径
        cos.uploadFile({
          Bucket: this.options.bucket,
          Region: this.options.region,
          Key: this.uploadPath,
          FilePath: filePath, // 直接使用文件路径，SDK会处理文件读取
          ContentType: this.options.fileType,
          SliceSize: this.options.chunkSize,
          onProgress: (progressData) => {
            // 计算上传进度百分比
            const progress = Math.round((progressData.loaded / progressData.total) * 100);
            this.progress = progress;
            
            // 调用进度回调
            this.options.onProgress({
              progress: progress,
              loaded: progressData.loaded,
              total: progressData.total,
              speed: progressData.speed
            });
            
            console.log(`上传进度: ${progress}%`);
          }
        }, (err, data) => {
          if (err) {
            console.error('❌ 上传失败:', err);
            this.options.onError(err);
            reject(err);
          } else {
            console.log('✅ 上传成功:', data);
            
            // 构建返回结果
            const result = {
              success: true,
              data: data,
              fileName: this.fileName,
              fileUrl: `https://${this.options.bucket}.cos.${this.options.region}.myqcloud.com/${this.uploadPath}`,
              key: this.uploadPath,
              bucket: this.options.bucket,
              region: this.options.region
            };
            
            this.options.onSuccess(result);
            resolve(result);
          }
        });
      });
    } catch (error) {
      console.error('❌ 通过文件路径上传失败:', error);
      throw error;
    }
  }

  /**
   * 获取当前上传状态
   */
  getUploadStatus() {
    return {
      isUploading: this.isUploading,
      isPaused: this.isPaused,
      progress: this.progress,
      fileName: this.fileName,
      fileSize: this.fileSize,
      region: this.options.region,
      bucket: this.options.bucket
    };
  }
}

export default COSDirectUploader;
