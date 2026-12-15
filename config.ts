function required(name: string): string {
  const val = process.env[name];
  if (!val) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return val;
}

const config = {
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/girlrobot',
  jwtSecret: required('JWT_SECRET'),
  port: process.env.PORT || 3000,
  // Where uploaded files live (relative to the working directory). Overridable
  // so scripts can be rehearsed against a copy of the uploads.
  uploadsDir: process.env.UPLOADS_DIR || 'uploads',
};

export default config;
