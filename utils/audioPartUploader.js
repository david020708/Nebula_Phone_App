// Audio Part Uploader Module for Nebula
// Handles large audio file uploads using the new audio-part API

import api from '../api';
import cosConfig from '../cos_config.js';

class AudioPartUploader {
  constructor(studentId, teacherId, file, chunkSize = 1024 * 1024, maxConcurrent = 3) {
    this.studentId = studentId;    // 学生ID
    this.teacherId = teacherId;    // 老师ID
    this.file = file;              // 要上传的文件
    
    // 设置最大分片大小为4MB，向上兼容：如果传入的分片大小小于等于4MB则使用传入值，否则使用4MB
    const MAX_CHUNK_SIZE = 4 * 1024 * 1024; // 4MB最大分片大小
    this.chunkSize = chunkSize <= MAX_CHUNK_SIZE ? chunkSize : MAX_CHUNK_SIZE;
    
    this.totalChunks = Math.ceil(file.size / this.chunkSize);  // 总块数
    this.maxConcurrent = maxConcurrent; // 最大并发数（默认3个）
    this.taskId = null;            // 任务ID
    this.taskName = null;          // 任务名称
    this.uploadedChunks = 0;       // 已上传块数
    this.progress = 0;             // 上传进度（0-100）
    this.isUploading = false;      // 上传状态
    this.fileUrl = '';             // 服务器返回的完整文件URL
    
    // 腾讯COS配置（使用全局配置）
    this.cosConfig = {
      region: cosConfig.COS_REGION        // 从全局配置获取区域
    };
    
    console.log('AudioPartUploader constructor: file.size=' + file.size + ', requested chunkSize=' + chunkSize + ', actual chunkSize=' + this.chunkSize + ', totalChunks=' + this.totalChunks + ', maxConcurrent=' + this.maxConcurrent);
  }

  /**
   * 初始化上传，获取任务ID和任务名称
   */
  async initUpload() {
    try {
      // 详细记录初始化参数
      console.log('=== 初始化音频上传任务 ===');
      console.log('studentId:', this.studentId);
      console.log('teacherId:', this.teacherId);
      console.log('cosRegion:', this.cosConfig.region);
      
      const result = await api.audioPart.initAudioUpload({
        studentId: this.studentId,
        teacherId: this.teacherId,
        cosRegion: this.cosConfig.region
      });

      // 详细记录API返回结果
      console.log('=== initAudioUpload API 返回结果 ===');
      console.log('完整返回数据:', JSON.stringify(result, null, 2));
      console.log('result类型:', typeof result);
      console.log('result.success:', result.success);
      console.log('result.message:', result.message);
      console.log('result.taskId:', result.taskId);
      console.log('result.taskName:', result.taskName);
      console.log('result.error:', result.error);

      // 检查后端返回的数据结构
      if (result.success === true) {
        // 兼容不同的返回结构
        this.taskId = result.taskId || result.data?.taskId || result.id;
        this.taskName = result.taskName || result.data?.taskName || result.name;
        
        if (this.taskId && this.taskName) {
          console.log('上传初始化成功，任务ID：', this.taskId, '任务名称：', this.taskName);
          return true;
        } else {
          console.error('初始化上传成功但缺少必要的任务信息:', { taskId: this.taskId, taskName: this.taskName });
          // 如果缺少任务信息但success为true，尝试从返回数据中提取文件URL（如果存在）
          this.fileUrl = result.fileUrl || result.data?.fileUrl || '';
          if (this.fileUrl) {
            console.log('虽然缺少任务信息，但已获取到文件URL:', this.fileUrl);
            return true;
          }
          throw new Error('初始化上传成功但缺少必要的任务信息');
        }
      } else {
        // 处理各种失败情况
        const errorMessage = result.message || result.error || '初始化上传失败';
        console.error('初始化上传失败，后端返回错误:', errorMessage);
        throw new Error(errorMessage);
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
    if (!this.taskId || !this.taskName) {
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
      console.log(`调用uploadAudioChunk API，参数：`, {
        taskId: this.taskId,
        taskName: this.taskName,
        chunkNumber: chunkNumber,
        isLastChunk: isLastChunk,
        totalChunks: this.totalChunks,
        chunkByteLength: chunk.byteLength
      });
      
      const result = await api.audioPart.uploadAudioChunk({
        taskId: this.taskId,
        taskName: this.taskName,
        chunkNumber: chunkNumber,
        isLastChunk: isLastChunk,
        totalChunks: this.totalChunks,
        chunk: chunk
      });

      console.log(`uploadAudioChunk API返回结果：`, result);
      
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
   * 执行完整的分块上传（并发上传）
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
      
      // 2. 上传所有分块（并发上传，限制最大并发数）
      const uploadResults = [];
      const uploadQueue = []; // 任务队列
      let currentIndex = 0;
      
      // 并发上传函数
      async function processChunk() {
        while (currentIndex < this.totalChunks && this.isUploading) {
          const chunkIndex = currentIndex;
          currentIndex++;
          
          try {
            const result = await this.uploadChunk(chunkIndex);
            uploadResults[chunkIndex] = result;
          } catch (error) {
            console.error(`分块 ${chunkIndex} 上传失败：`, error);
            throw error; // 传播错误，终止整个上传过程
          }
        }
      }
      
      // 启动并发上传任务
      const maxConcurrentTasks = Math.min(this.maxConcurrent, this.totalChunks);
      for (let i = 0; i < maxConcurrentTasks; i++) {
        uploadQueue.push(processChunk.call(this));
      }
      
      // 等待所有分块上传完成
      await Promise.all(uploadQueue);

      if (this.isUploading) {
        console.log('所有分块上传完成！');
        this.isUploading = false;
        return {
          success: true,
          taskId: this.taskId,
          taskName: this.taskName,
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
      taskId: this.taskId,
      taskName: this.taskName,
      fileUrl: this.fileUrl
    };
  }
}

// Export the class
export default AudioPartUploader;
