import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    "public/engine/**",
    "dist/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    "outputs/**",
    "work/**",
  ]),
  {
    // Crossing a tool boundary must release the current document's files, workers and room state.
    // These Vinext routes intentionally use full-page navigation instead of the Next router.
    files: ["app/shop.tsx", "app/support.tsx", "app/not-found.tsx"],
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {
    // Both the static build and the Worker serve native SVGs, local previews and generated QR codes.
    // Neither build has a Next image optimization endpoint.
    files: ["app/*.tsx", "scripts/pages/main.tsx"],
    rules: { "@next/next/no-img-element": "off" },
  },
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
