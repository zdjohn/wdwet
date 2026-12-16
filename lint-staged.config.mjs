const config = {
  "*.{ts,tsx,mjs}": ["prettier --write", "eslint --fix --max-warnings 0"],
  "*.{json,css,md,yml,yaml}": ["prettier --write --ignore-unknown"],
};

export default config;
