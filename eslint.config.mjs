import js from "@eslint/js";
import globals from "globals";
export default [
  { ignores: ["dist/", "desktop/app/", "desktop/pkg/"] },
  js.configs.recommended,
  { rules: { "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }] } },
  { files: ["shared/**", "web/**", "desktop/platform.js"], languageOptions: { globals: { ...globals.browser, ...globals.serviceworker, __FILES__: "readonly" } } },
  { files: ["desktop/main.js", "desktop/preload.js"], languageOptions: { sourceType: "commonjs", globals: globals.node } },
  { files: ["api/**", "test/**", "*.mjs", "desktop/*.mjs"], languageOptions: { globals: globals.node } },
];
