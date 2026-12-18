import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Игнорируем служебные и сторонние файлы.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "public/**",
    "node_modules/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
