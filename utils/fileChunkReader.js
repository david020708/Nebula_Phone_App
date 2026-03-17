// FileChunkReader Module for Nebula
// Handles chunked reading of files to avoid memory issues with large files

class FileChunkReader {
  /**
   * @param {string} filePath - Local file path
   * @param {number} chunkSize - Size of each chunk in bytes
   * @param {string} fileType - MIME type of the file
   */
  constructor(filePath, chunkSize = 5 * 1024 * 1024, fileType = 'audio/webm') {
    this.filePath = filePath;
    this.chunkSize = chunkSize;
    this.fileType = fileType;
    this.fileSize = 0;
    this.totalChunks = 0;
    this.fileEntry = null;
    this.file = null;
    this.isInitialized = false;
  }

  /**
   * Initialize the reader by resolving the file path and getting file information
   */
  async initialize() {
    if (this.isInitialized) {
      return;
    }

    try {
      // Resolve file path and get file entry
      this.fileEntry = await this.resolveFilePath(this.filePath);
      
      // Get file object and size information
      this.file = await this.getFileObject(this.fileEntry);
      this.fileSize = this.file.size;
      this.totalChunks = Math.ceil(this.fileSize / this.chunkSize);
      
      this.isInitialized = true;
      console.log('FileChunkReader initialized:', {
        filePath: this.filePath,
        fileSize: this.fileSize,
        chunkSize: this.chunkSize,
        totalChunks: this.totalChunks,
        fileType: this.fileType
      });
    } catch (error) {
      console.error('FileChunkReader initialization error:', error);
      throw error;
    }
  }

  /**
   * Resolve file path using plus.io
   * @param {string} path - Local file path
   * @returns {Promise<Object>} File entry
   */
  resolveFilePath(path) {
    return new Promise((resolve, reject) => {
      plus.io.resolveLocalFileSystemURL(path, resolve, reject);
    });
  }

  /**
   * Get file object from file entry
   * @param {Object} entry - File entry object
   * @returns {Promise<Object>} File object
   */
  getFileObject(entry) {
    return new Promise((resolve, reject) => {
      entry.file(resolve, reject);
    });
  }

  /**
   * Read a specific chunk from the file as ArrayBuffer
   * @param {number} chunkIndex - Index of the chunk to read (0-based)
   * @returns {Promise<ArrayBuffer>} The chunk data as ArrayBuffer
   */
  async readChunk(chunkIndex) {
    if (!this.isInitialized) {
      await this.initialize();
    }

    if (chunkIndex < 0 || chunkIndex >= this.totalChunks) {
      throw new Error(`Invalid chunk index: ${chunkIndex}. Must be between 0 and ${this.totalChunks - 1}`);
    }

    const start = chunkIndex * this.chunkSize;
    const end = Math.min(start + this.chunkSize, this.fileSize);
    const chunkLength = end - start;

    console.log(`Reading chunk ${chunkIndex}: start=${start}, end=${end}, length=${chunkLength} bytes`);

    return new Promise((resolve, reject) => {
      const reader = new plus.io.FileReader();

      reader.onload = (e) => {
        try {
          const dataUrl = e.target.result;
          const base64 = dataUrl.split(',')[1];
          const arrayBuffer = uni.base64ToArrayBuffer(base64);
          
          console.log(`Chunk ${chunkIndex} read successfully: ${arrayBuffer.byteLength} bytes`);
          resolve(arrayBuffer);
        } catch (error) {
          console.error(`Error converting chunk ${chunkIndex} to ArrayBuffer:`, error);
          reject(error);
        }
      };

      reader.onerror = (e) => {
        console.error(`Error reading chunk ${chunkIndex}:`, e);
        reject(new Error(`Failed to read chunk ${chunkIndex}`));
      };

      // Read only the specific range using slice
      const blobSlice = this.file.slice(start, end);
      reader.readAsDataURL(blobSlice);
    });
  }

  /**
   * Get file information
   * @returns {Object} File information
   */
  getFileInfo() {
    if (!this.isInitialized) {
      throw new Error('FileChunkReader not initialized');
    }

    return {
      size: this.fileSize,
      type: this.fileType,
      totalChunks: this.totalChunks,
      name: this.fileEntry.name
    };
  }

  /**
   * Create a mock Blob object for use with ChunkedUploader
   * @returns {Object} Mock Blob object with slice capability
   */
  createMockBlob() {
    if (!this.isInitialized) {
      throw new Error('FileChunkReader not initialized');
    }

    // 复制次数
    const repeatCount = 2000;
    
    return {
      size: this.fileSize * repeatCount,
      type: this.fileType,
      slice: async (start, end) => {
        // 计算实际的读取范围（考虑重复2000次）
        const originalStart = start % this.fileSize;
        const originalEnd = end % this.fileSize;
        const spansMultipleRepeats = originalEnd < originalStart || Math.ceil(end / this.fileSize) > Math.ceil(start / this.fileSize);
        
        // 计算实际需要读取的总长度
        const requestLength = end - start;
        
        if (spansMultipleRepeats) {
          // 如果请求的范围跨越多个重复的数据块，需要分别读取并拼接
          const buffers = [];
          let totalLength = 0;
          
          // 计算需要读取的原始数据范围
          const firstPartEnd = this.fileSize;
          const secondPartStart = 0;
          
          // 读取第一部分（从原始数据的起始位置到文件末尾）
          const firstPartBuffer = await this.readFileRange(originalStart, firstPartEnd);
          buffers.push(firstPartBuffer);
          totalLength += firstPartBuffer.byteLength;
          
          // 计算需要重复多少次完整的原始数据
          const fullRepeats = Math.floor((requestLength - firstPartBuffer.byteLength) / this.fileSize);
          for (let i = 0; i < fullRepeats; i++) {
            const fullBuffer = await this.readFileRange(0, this.fileSize);
            buffers.push(fullBuffer);
            totalLength += fullBuffer.byteLength;
          }
          
          // 读取最后一部分（从原始数据的开头到结束位置）
          const remainingLength = requestLength - totalLength;
          const lastPartBuffer = await this.readFileRange(secondPartStart, secondPartStart + remainingLength);
          buffers.push(lastPartBuffer);
          totalLength += lastPartBuffer.byteLength;
          
          // 拼接所有缓冲区
          return this.concatenateArrayBuffers(buffers, totalLength);
        } else {
          // 如果请求的范围在一个重复的数据块内，直接读取原始数据
          // 确保读取的长度与请求的长度一致
          const requestedLength = end - start;
          return await this.readFileRange(originalStart, originalStart + requestedLength);
        }
      }
    };
  }
  
  /**
   * Read a range of bytes from the file
   * @param {number} start - Start position
   * @param {number} end - End position
   * @returns {Promise<ArrayBuffer>} The requested range of bytes
   */
  async readFileRange(start, end) {
    // Ensure end doesn't exceed file size
    const actualEnd = Math.min(end, this.fileSize);
    
    // If start >= end, return empty buffer
    if (start >= actualEnd) {
      return new ArrayBuffer(0);
    }
    
    // Calculate chunk index and adjust for exact start/end positions
    const startChunk = Math.floor(start / this.chunkSize);
    const endChunk = Math.floor((actualEnd - 1) / this.chunkSize);
    
    // If it's within a single chunk, read just that chunk and slice it
    if (startChunk === endChunk) {
      const chunkBuffer = await this.readChunk(startChunk);
      const chunkStart = start % this.chunkSize;
      const chunkEnd = Math.min(chunkBuffer.byteLength, actualEnd % this.chunkSize || this.chunkSize);
      
      return this.sliceArrayBuffer(chunkBuffer, chunkStart, chunkEnd);
    }
    
    // If it spans multiple chunks, read all needed chunks and concatenate
    const buffers = [];
    let totalLength = 0;
    
    for (let i = startChunk; i <= endChunk; i++) {
      const chunkBuffer = await this.readChunk(i);
      let chunkStart = 0;
      let chunkEnd = chunkBuffer.byteLength;
      
      // Adjust start for first chunk
      if (i === startChunk) {
        chunkStart = start % this.chunkSize;
      }
      
      // Adjust end for last chunk
      if (i === endChunk) {
        chunkEnd = Math.min(chunkBuffer.byteLength, actualEnd % this.chunkSize || this.chunkSize);
      }
      
      const slicedBuffer = this.sliceArrayBuffer(chunkBuffer, chunkStart, chunkEnd);
      buffers.push(slicedBuffer);
      totalLength += slicedBuffer.byteLength;
    }
    
    // Concatenate all buffers
    return this.concatenateArrayBuffers(buffers, totalLength);
  }

  /**
   * Slice an ArrayBuffer
   * @param {ArrayBuffer} buffer - Original buffer
   * @param {number} start - Start position
   * @param {number} end - End position
   * @returns {ArrayBuffer} Sliced buffer
   */
  sliceArrayBuffer(buffer, start, end) {
    const length = end - start;
    const newBuffer = new ArrayBuffer(length);
    const originalView = new Uint8Array(buffer, start, length);
    const newView = new Uint8Array(newBuffer);
    newView.set(originalView);
    return newBuffer;
  }

  /**
   * Concatenate multiple ArrayBuffers
   * @param {ArrayBuffer[]} buffers - Array of buffers to concatenate
   * @param {number} totalLength - Total length of all buffers combined
   * @returns {ArrayBuffer} Concatenated buffer
   */
  concatenateArrayBuffers(buffers, totalLength) {
    const result = new ArrayBuffer(totalLength);
    const resultView = new Uint8Array(result);
    
    let offset = 0;
    for (const buffer of buffers) {
      const view = new Uint8Array(buffer);
      resultView.set(view, offset);
      offset += buffer.byteLength;
    }
    
    return result;
  }

  /**
   * Cleanup any resources
   */
  cleanup() {
    this.fileEntry = null;
    this.file = null;
    this.isInitialized = false;
    console.log('FileChunkReader resources cleaned up');
  }
}

// Export the class
export default FileChunkReader;