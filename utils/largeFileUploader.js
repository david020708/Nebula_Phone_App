// Large File Uploader Module for Nebula
// Handles large file uploads without chunking in uni-app

class LargeFileUploader {
  constructor(filePath, uploadUrl, options = {}) {
    this.filePath = filePath;      // 本地文件路径
    this.uploadUrl = uploadUrl;    // 上传接口URL
    this.options = options;        // 上传选项
    
    // 配置默认值
    this.config = {
      timeout: options.timeout || 600000, // 超时时间（默认10分钟）
      fileType: options.fileType || 'audio', // 文件类型
      name: options.name || 'file', // 后端接收文件的字段名
      headers: options.headers || {}, // 自定义请求头
      formData: options.formData || {}, // 其他表单数据
      onProgress: options.onProgress || (() => {}), // 进度回调
      onSuccess: options.onSuccess || (() => {}), // 成功回调
      onFail: options.onFail || (() => {}), // 失败回调
      maxRetries: options.maxRetries || 3, // 最大重试次数
      retryDelay: options.retryDelay || 1000 // 重试延迟（毫秒）
    };
    
    this.isUploading = false;      // 上传状态
    this.uploadTask = null;        // 上传任务实例
    this.currentRetry = 0;         // 当前重试次数
    this.progress = 0;             // 上传进度（0-100）
  }
  
  /**
   * 开始上传文件
   */
  startUpload() {
    if (this.isUploading) {
      console.warn('上传已经在进行中');
      return Promise.reject(new Error('上传已经在进行中'));
    }
    
    return new Promise((resolve, reject) => {
      this.isUploading = true;
      this.progress = 0;
      
      console.log('开始上传文件:', this.filePath);
      console.log('上传到:', this.uploadUrl);
      
      // 创建上传任务
      this.uploadTask = uni.uploadFile({
        url: this.uploadUrl,
        filePath: this.filePath,
        name: this.config.name,
        header: {
          'Content-Type': 'multipart/form-data',
          ...this.config.headers
        },
        formData: this.config.formData,
        timeout: this.config.timeout,
        success: (res) => {
          this.isUploading = false;
          this.uploadTask = null;
          
          console.log('文件上传成功:', res);
          
          // 解析响应数据
          let data;
          try {
            data = JSON.parse(res.data);
          } catch (e) {
            data = res.data;
          }
          
          this.config.onSuccess(data, res);
          resolve(data);
        },
        fail: (err) => {
          this.isUploading = false;
          
          console.error('文件上传失败:', err);
          
          // 处理重试逻辑
          if (this.currentRetry < this.config.maxRetries) {
            this.currentRetry++;
            console.log(`开始第 ${this.currentRetry} 次重试...`);
            
            // 延迟重试
            setTimeout(() => {
              this.startUpload().then(resolve).catch(reject);
            }, this.config.retryDelay);
          } else {
            console.error('已达到最大重试次数，上传失败');
            this.uploadTask = null;
            this.config.onFail(err);
            reject(err);
          }
        },
        complete: () => {
          this.uploadTask = null;
        }
      });
      
      // 监听上传进度
      if (this.uploadTask) {
        this.uploadTask.onProgressUpdate((progress) => {
          this.progress = progress.progress;
          console.log(`上传进度: ${this.progress}%`);
          this.config.onProgress(progress);
        });
      }
    });
  }
  
  /**
   * 暂停上传
   */
  pauseUpload() {
    if (this.uploadTask) {
      this.uploadTask.abort();
      this.uploadTask = null;
      this.isUploading = false;
      console.log('上传已暂停');
      return true;
    }
    return false;
  }
  
  /**
   * 取消上传
   */
  cancelUpload() {
    return this.pauseUpload();
  }
  
  /**
   * 获取当前上传状态
   */
  getUploadStatus() {
    return {
      isUploading: this.isUploading,
      progress: this.progress,
      currentRetry: this.currentRetry,
      maxRetries: this.config.maxRetries
    };
  }
  
  /**
   * 检查文件是否存在
   */
  async checkFileExists() {
    return new Promise((resolve) => {
      plus.io.resolveLocalFileSystemURL(this.filePath, () => {
        resolve(true);
      }, () => {
        resolve(false);
      });
    });
  }
  
  /**
   * 获取文件信息
   */
  async getFileInfo() {
    return new Promise((resolve, reject) => {
      plus.io.resolveLocalFileSystemURL(this.filePath, (entry) => {
        entry.file((file) => {
          resolve({
            name: entry.name,
            size: file.size,
            type: file.type || '',
            lastModified: file.lastModifiedDate
          });
        }, reject);
      }, reject);
    });
  }
}

export default LargeFileUploader;
