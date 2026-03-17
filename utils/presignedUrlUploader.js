// Presigned URL Uploader Module for Nebula
// Uses presigned URL to upload files directly to COS
import api from '../api';
import cosConfig from '../cos_config';
import FileChunkReader from './fileChunkReader';

class PresignedUrlUploader {
  constructor(studentId, teacherId, fileOrPath, options = {}) {
    this.studentId = studentId;
    this.teacherId = teacherId;
    
    // 处理文件或文件路径
    if (typeof fileOrPath === 'string') {
      // 文件路径
      this.filePath = fileOrPath;
      this.fileName = options.fileName || `audio_${Date.now()}.webm`;
      this.fileSize = options.fileSize || 0;
      this.isFilePath = true;
    } else {
      // 文件对象
      this.file = fileOrPath;
      this.fileName = fileOrPath.name || `audio_${Date.now()}.webm`;
      this.fileSize = fileOrPath.size || 0;
      this.isFilePath = false;
    }
    
    // 配置选项
    this.options = {
      region: options.region || 'eu-frankfurt',
      fileType: options.fileType || 'audio/webm',
      onProgress: options.onProgress || (() => {}),
      onSuccess: options.onSuccess || (() => {}),
      onError: options.onError || (() => {})
    };
    
    // 上传状态
    this.isUploading = false;
    this.progress = 0;
    
    // 文件分块读取器
    this.fileChunkReader = null;
    
    // 上传结果
    this.uploadResult = null;
  }
  
  /**
   * 获取预签名URL
   */
  async getPresignedUrl() {
    try {
      console.log('=== 获取预签名URL ===');
      console.log('学生ID:', this.studentId);
      console.log('老师ID:', this.teacherId);
      
      // 调用预签名URL生成接口
      const presignedResponse = await api.generatePresignedUrl.generatePresignedUrl({
        student_id: this.studentId,
        teacher_id: this.teacherId,
        bucket_region: this.options.region,
        file_name: this.fileName,
        file_type: this.options.fileType
      });
      
      if (!presignedResponse.success || !presignedResponse.presigned_url) {
        throw new Error('获取预签名URL失败: ' + (presignedResponse.message || '未知错误'));
      }
      
      console.log('✅ 成功获取预签名URL');
      console.log('预签名URL:', presignedResponse.presigned_url);
      console.log('生成的文件名:', presignedResponse.file_name);
      console.log('URL过期时间:', presignedResponse.expires_in, '秒');
      
      return presignedResponse;
    } catch (error) {
      console.error('❌ 获取预签名URL失败:', error);
      throw error;
    }
  }
  
  /**
   * 使用PUT方法上传文件到预签名URL
   * @param {Blob|File|Object} fileContent - 文件内容（Blob、File或模拟Blob对象）
   * @param {string} presignedUrl - 预签名URL
   * @returns {Promise} - 上传结果
   */
  async uploadFileToPresignedUrl(fileContent, presignedUrl) {
    try {
      console.log('使用uni.request上传文件到预签名URL');
      
      // 检查是否是模拟的Blob对象（来自FileChunkReader.createMockBlob）
      let uploadData = fileContent;
      
      // 检测是否为真实的Blob对象
      const isRealBlob = fileContent instanceof Blob || fileContent instanceof File;
      const isMockBlob = fileContent.slice && typeof fileContent.slice === 'function' && !fileContent.arrayBuffer;
      
      if (isRealBlob) {
        console.log('处理真实Blob对象，大小:', fileContent.size, 'bytes');
        // 真实Blob对象直接使用
        uploadData = fileContent;
      } else if (isMockBlob) {
        console.log('处理模拟Blob对象，读取完整内容');
        // 读取完整文件内容
        uploadData = await fileContent.slice(0, fileContent.size);
      } else {
        console.warn('处理未知类型的文件内容:', Object.prototype.toString.call(fileContent));
      }
      
      // 使用uni.request发送PUT请求
      const result = await uni.request({
        url: presignedUrl,
        method: 'PUT',
        data: uploadData,
        header: {
          'Content-Type': this.options.fileType
        },
        timeout: 300000, // 延长超时时间到5分钟
        responseType: 'text'
      });
      
      if (result.statusCode >= 200 && result.statusCode < 300) {
        console.log('✅ 上传成功，状态码:', result.statusCode);
        // 手动触发100%进度
        this.progress = 100;
        this.options.onProgress({
          progress: 100,
          loaded: this.fileSize,
          total: this.fileSize
        });
        return {
          success: true,
          status: result.statusCode,
          statusText: '上传成功',
          uploadedSize: this.fileSize
        };
      } else {
        console.error('❌ 上传失败:', result.statusCode, result.data);
        throw new Error(`上传失败: ${result.statusCode} ${result.data || '未知错误'}`);
      }
    } catch (error) {
      console.error('❌ 上传过程中发生错误:', error);
      // 添加更多错误信息
      if (error.errMsg) {
        console.error('错误详情:', error.errMsg);
      }
      throw error;
    }
  }
  
  /**
   * 从文件路径读取文件内容
   * @param {string} filePath - 文件路径
   * @returns {Promise<Blob>} - 文件内容
   */
  async readFileFromPath(filePath) {
    try {
      // 使用FileChunkReader来读取文件内容
      console.log('=== 使用FileChunkReader读取文件 ===');
      console.log('文件路径:', filePath);
      
      // 创建并初始化FileChunkReader
      this.fileChunkReader = new FileChunkReader(
        filePath,
        5 * 1024 * 1024, // 5MB chunks，与FileChunkReader默认一致
        this.options.fileType
      );
      
      // 初始化FileChunkReader
      await this.fileChunkReader.initialize();
      
      // 读取整个文件内容
      const fileInfo = this.fileChunkReader.getFileInfo();
      console.log('文件信息:', fileInfo);
      
      // 读取整个文件范围
      const fileContentBuffer = await this.fileChunkReader.readFileRange(0, fileInfo.size);
      console.log('文件读取完成，ArrayBuffer大小:', fileContentBuffer.byteLength, '字节');
      
      // 直接返回ArrayBuffer，不转换为Blob
      return fileContentBuffer;
    } catch (error) {
      console.error('从文件路径读取文件失败:', error);
      throw error;
    }
  }
  
  /**
   * 开始上传
   */
  async startUpload() {
    if (this.isUploading) {
      console.warn('上传已经在进行中');
      return this.uploadResult;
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
      this.progress = 0;
      
      // 1. 获取预签名URL
      const presignedData = await this.getPresignedUrl();
      
      // 2. 准备文件内容
      let fileContent;
      if (this.isFilePath) {
        console.log('=== 从文件路径读取文件内容 ===');
        // 使用FileChunkReader的createMockBlob方法来避免内存问题
        // 创建并初始化FileChunkReader
        this.fileChunkReader = new FileChunkReader(
          this.filePath,
          5 * 1024 * 1024, // 5MB chunks，与FileChunkReader默认一致
          this.options.fileType
        );
        // 初始化FileChunkReader
        await this.fileChunkReader.initialize();
        // 创建模拟的Blob对象（自动重复2000次）
        fileContent = this.fileChunkReader.createMockBlob();
        // 更新文件大小
        this.fileSize = fileContent.size;
      } else {
        console.log('=== 使用文件对象上传 ===');
        fileContent = this.file;
        // 更新文件大小
        this.fileSize = this.file.size;
      }
      
      console.log('模拟大文件完成，文件大小:', this.fileSize, '字节');
      console.log('文件内容类型:', Object.prototype.toString.call(fileContent));
      
      // 3. 使用预签名URL上传文件
      console.log('=== 开始上传到预签名URL ===');
      console.log('文件名:', this.fileName);
      console.log('文件大小:', this.fileSize, '字节');
      console.log('文件类型:', this.options.fileType);
      console.log('文件内容类型:', Object.prototype.toString.call(fileContent));
      
      await this.uploadFileToPresignedUrl(fileContent, presignedData.presigned_url);
      
      // 4. 构建上传结果
      this.uploadResult = {
        success: true,
        fileName: presignedData.file_name,
        fileUrl: presignedData.presigned_url.split('?')[0], // 去除查询参数，得到文件URL
        presignedUrl: presignedData.presigned_url,
        bucket: presignedData.bucket,
        region: presignedData.region,
        student_id: presignedData.student_id,
        teacher_id: presignedData.teacher_id,
        timestamp: presignedData.timestamp,
        key: presignedData.file_name // 兼容旧接口，提供key字段
      };
      
      this.options.onSuccess(this.uploadResult);
      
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
}

export default PresignedUrlUploader;