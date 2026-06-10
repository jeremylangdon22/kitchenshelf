import { v2 as cloudinary } from 'cloudinary'

let configured = false

function getCloudinary() {
  if (!configured) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key:    process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    })
    configured = true
  }
  return cloudinary
}

const ENV_PREFIX: Record<string, string> = {
  production:  'prod',
  staging:     'staging',
  development: 'local',
}

export function cloudinaryFolder(name: string): string {
  const prefix = ENV_PREFIX[process.env.NODE_ENV ?? ''] ?? 'local'
  return `${prefix}/${name}`
}

export async function deleteImage(url: string): Promise<void> {
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[^.]+$/)
  if (!match) return
  const publicId = match[1]
  const cld = getCloudinary()
  await cld.uploader.destroy(publicId)
}

export async function uploadImage(buffer: Buffer, folder: string): Promise<string> {
  const cld = getCloudinary()
  return new Promise((resolve, reject) => {
    const stream = cld.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (err, result) => {
        if (err || !result) return reject(err ?? new Error('Cloudinary upload failed'))
        resolve(result.secure_url)
      }
    )
    stream.end(buffer)
  })
}
