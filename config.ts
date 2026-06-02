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
};

export default config;
