export const MAX_PHOTO_BYTES = 200 * 1024 * 1024
export const PHOTO_TOO_LARGE = '单张原图不能超过 200 MB，请选择其他照片'

/** Check the size without decoding, resizing, or re-encoding the selected file. */
export async function validatePhoto(path: string, knownSize?: number): Promise<void> {
  let size = knownSize
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
    // #ifdef H5
    const response = await fetch(path)
    if (!response.ok) throw new Error('无法读取照片，请重新选择')
    size = (await response.blob()).size
    // #endif
    // #ifdef MP-WEIXIN
    size = await new Promise<number>((resolve, reject) => uni.getFileSystemManager().getFileInfo({
      filePath: path,
      success: result => resolve(result.size),
      fail: () => reject(new Error('无法读取照片，请重新选择')),
    }))
    // #endif
  }
  if (size !== undefined && size > MAX_PHOTO_BYTES) throw new Error(PHOTO_TOO_LARGE)
}
