import { registerAs } from '@nestjs/config';

export default registerAs('config', () => {
  return {
    postgres: {
      port: parseInt(process.env.POSTGRES_PORT || '', 10),
      host: process.env.POSTGRES_HOST,
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      dbName: process.env.POSTGRES_DB,
    },
    apiKey: process.env.API_KEY,
    portalSystemUserId: process.env.PORTAL_SYSTEM_USER_ID,
    whatsapp: {
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
      appId: process.env.META_APP_ID,
      signupConfigId: process.env.META_WHATSAPP_SIGNUP_CONFIG_ID,
      encryptionKey: process.env.WHATSAPP_CREDENTIAL_KEY,
      appSecret: process.env.META_APP_SECRET,
      apiVersion: process.env.META_API_VERSION,
    },
    ai: {
      provider: process.env.AI_PROVIDER,
      model: process.env.AI_MODEL,
      openAiApiKey: process.env.OPENAI_API_KEY,
      openAiBaseUrl: process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
    },
    s3: {
      region: process.env.AWS_S3_REGION,
      endpoint: process.env.AWS_S3_ENDPOINT,
      accessKeyId: process.env.AWS_S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_S3_SECRET_ACCESS_KEY,
      bucketName: process.env.AWS_S3_BUCKET_NAME,
    },
  };
});
