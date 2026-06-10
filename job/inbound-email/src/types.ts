// SNS event delivered to Lambda
export interface SnsEvent {
  Records: SnsRecord[]
}

export interface SnsRecord {
  EventSource: 'aws:sns'
  Sns: {
    Message: string  // JSON-encoded SesNotification
  }
}

// SES notification published to SNS
export interface SesNotification {
  notificationType: 'Received'
  receipt: {
    action: {
      type: 'S3'
      bucketName: string
      objectKey: string
    }
  }
  mail: {
    source: string  // envelope sender (MAIL FROM)
    commonHeaders: {
      from: string[]
      subject?: string[]
    }
  }
}

export interface ProcessResult {
  referencesCreated: number
  bounced: boolean
}
