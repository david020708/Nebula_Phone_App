// Chunked Uploader Module for Nebula
// Handles large file uploads using chunked upload technique

import api from '../api';

class ChunkedUploader {
  constructor(uniqueId, teacherId, studentId, file, chunkSize = 5 * 1024 * 1024) {
    this.uniqueId = uniqueId;      // 唯一标识符
    this.teacherId = teacherId;    // 老师ID
    this.studentId = studentId;    // 学生ID
    this.file = file;              // 要上传的文件
    this.chunkSize = chunkSize;    // 分块大小（默认5MB）
    this.totalChunks = Math.ceil(file.size / chunkSize);  // 总块数
    this.baseFileName = null;      // 服务器返回的基础文件名
    this.uploadedChunks = 0;       // 已上传块数
    this.progress = 0;             // 上传进度（0-100）
    this.isUploading = false;      // 上传状态
    this.uploadUrl = '/api/upload-chunks';  // 上传接口URL
    this.fileUrl = '';             // 服务器返回的完整文件URL
    
    console.log('ChunkedUploader constructor: file.size=' + file.size + ', chunkSize=' + chunkSize + ', totalChunks=' + this.totalChunks);
  }

  /**
   * 初始化上传，获取基础文件名
   */
  async initUpload() {
    try {
      // 详细记录初始化参数
      console.log('=== 初始化上传参数 ===');
      console.log('uniqueId:', this.uniqueId);
      console.log('teacherId:', this.teacherId, '(类型:', typeof this.teacherId, ')');
      console.log('studentId:', this.studentId, '(类型:', typeof this.studentId, ')');
      
      const result = await api.chunkUpload.initUpload({
        uniqueId: this.uniqueId,
        teacherId: this.teacherId,
        studentId: this.studentId
      });

      // 详细记录API返回结果
      console.log('=== initUpload API 返回结果 ===');
      console.log('完整返回数据:', JSON.stringify(result, null, 2));
      console.log('result.success:', result.success);
      console.log('result.message:', result.message);
      console.log('result.baseFileName:', result.baseFileName);

      if (result.success) {
        this.baseFileName = result.baseFileName;
        console.log('上传初始化成功，基础文件名：', this.baseFileName);
        return true;
      } else {
        console.error('初始化上传失败，后端返回错误:', result.message);
        throw new Error(result.message || '初始化上传失败');
      }
    } catch (error) {
      console.error('=== 初始化上传异常 ===');
      console.error('错误类型:', error.name);
      console.error('错误信息:', error.message);
      console.error('错误堆栈:', error.stack);
      console.error('完整错误对象:', JSON.stringify(error, null, 2));
      throw error;
    }
  }

  /**
   * 上传单个分块
   */
  async uploadChunk(chunkNumber) {
    if (!this.baseFileName) {
      throw new Error('请先初始化上传');
    }

    const start = chunkNumber * this.chunkSize;
    const end = Math.min(start + this.chunkSize, this.file.size);
    
    // 检查是否为最后一个分片
    const isLastChunk = chunkNumber === (this.totalChunks - 1);
    
    // 处理异步 slice 方法（来自 FileChunkReader）
    let chunk;
    try {
      chunk = await this.file.slice(start, end);
      console.log(`成功获取分块 ${chunkNumber}，大小：${chunk.byteLength} 字节，${isLastChunk ? '（最后一个分片）' : ''}`);
    } catch (error) {
      console.error(`获取分块 ${chunkNumber} 失败：`, error);
      throw error;
    }

    try {
      const result = await api.chunkUpload.uploadChunk({
        baseFileName: this.baseFileName,
        chunkNumber: chunkNumber,
        chunkSize: this.chunkSize,
        chunk: chunk,
        isLastChunk: isLastChunk
      });

      if (result.success) {
        this.uploadedChunks++;
        this.progress = Math.round((this.uploadedChunks / this.totalChunks) * 100);
        console.log(`分块 ${chunkNumber} 上传成功，进度：${this.progress}%，isLastChunk: ${isLastChunk}`);
        
        // 保存后端返回的fileUrl（如果有）
        if (result.fileUrl) {
          this.fileUrl = result.fileUrl;
        }
        
        return result;
      } else {
        throw new Error(result.message || `上传分块 ${chunkNumber} 失败`);
      }
    } catch (error) {
      console.error(`上传分块 ${chunkNumber} 出错：`, error);
      throw error;
    }
  }

  /**
   * 执行完整的分块上传
   */
  async startUpload() {
    if (this.isUploading) {
      console.warn('上传已经在进行中');
      return;
    }

    try {
      this.isUploading = true;
      
      // 1. 初始化上传
      await this.initUpload();
      
      // 2. 上传所有分块（串行上传，一次一个）
      const uploadResults = [];
      
      // 逐个上传分块
      for (let chunkIndex = 0; chunkIndex < this.totalChunks; chunkIndex++) {
        if (!this.isUploading) {
          break; // 如果上传已暂停，停止上传
        }
        
        try {
          const result = await this.uploadChunk(chunkIndex);
          uploadResults[chunkIndex] = result;
        } catch (error) {
          console.error(`分块 ${chunkIndex} 上传失败：`, error);
          throw error; // 传播错误，终止整个上传过程
        }
      }

      if (this.isUploading) {
        console.log('所有分块上传完成！');
        this.isUploading = false;
        return {
          success: true,
          baseFileName: this.baseFileName,
          totalChunks: this.totalChunks,
          message: '上传完成',
          fileUrl: this.fileUrl || ''
        };
      } else {
        console.log('上传已暂停');
        return {
          success: false,
          message: '上传已暂停'
        };
      }
    } catch (error) {
      this.isUploading = false;
      throw error;
    }
  }

  /**
   * 暂停上传
   */
  pauseUpload() {
    this.isUploading = false;
    console.log('上传已暂停');
  }

  /**
   * 获取当前上传状态
   */
  getUploadStatus() {
    return {
      isUploading: this.isUploading,
      progress: this.progress,
      uploadedChunks: this.uploadedChunks,
      totalChunks: this.totalChunks,
      baseFileName: this.baseFileName,
      fileUrl: this.fileUrl
    };
  }
}

// Export the class
export default ChunkedUploader;
