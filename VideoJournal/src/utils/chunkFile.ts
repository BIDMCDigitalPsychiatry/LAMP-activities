/**
 * Splits a File into chunks for multipart upload.
 * Manages part numbers and supports configurable chunk size.
 */

export const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB

export interface FileChunk {
  partNumber: number;
  blob: Blob;
  start: number;
  end: number;
}

/**
 * Split a file into parts for multipart upload.
 * @param file - The file to chunk
 * @param chunkSize - Size of each chunk in bytes (default 5MB; S3 min 5MB except last part)
 * @returns Promise of array of { partNumber, blob, start, end }
 */
export function getChunks(
  file: File,
  chunkSize: number = DEFAULT_CHUNK_SIZE
): Promise<FileChunk[]> {
  const size = Math.max(chunkSize, 5 * 1024 * 1024);
  const chunks: FileChunk[] = [];
  let partNumber = 1;
  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(offset + size, file.size);
    chunks.push({
      partNumber,
      blob: file.slice(offset, end),
      start: offset,
      end,
    });
    offset = end;
    partNumber += 1;
  }
  return Promise.resolve(chunks);
}

/**
 * Get the total number of parts for a file.
 */
export function getPartCount(file: File, chunkSize: number = DEFAULT_CHUNK_SIZE): number {
  const size = Math.max(chunkSize, 5 * 1024 * 1024);
  return Math.ceil(file.size / size);
}
