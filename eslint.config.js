import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import i18next from "eslint-plugin-i18next";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

// SVC-527: the SVC-517 design rules, so palette colours, `dark:` classes,
// arbitrary text sizes, hex colours and the banned radii can't creep back.
// Each pattern is checked in every string literal and template chunk, which
// covers className, cn()/clsx() arguments, ternaries and class maps alike.
// The only exceptions, each on the line before:
//   // eslint-disable-next-line no-restricted-syntax -- design-rule: badge
//   // eslint-disable-next-line no-restricted-syntax -- design-rule: decorative tint
// No other reason (src/test/design-lint.test.ts checks). `.ts` and `.css`
// stay covered by src/test/palette-sweep.test.ts and radius-sweep.test.ts.
const DESIGN_MESSAGE = "Use a theme token / type step / radius from the UI/UX spec (SVC-517).";
const DESIGN_BANNED = [
  // Palette colour classes.
  String.raw`\b(bg|text|border|ring|from|to|via|fill|stroke)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b`,
  // dark: variants (the tokens switch on their own).
  String.raw`\bdark:`,
  // Arbitrary text sizes (the five-step type scale, SVC-525).
  String.raw`\btext-\[\d`,
  // Hex colours.
  String.raw`#[0-9a-fA-F]{6}\b`,
  // Radii outside xl / lg / full / 2xl (SVC-526).
  String.raw`\brounded(-[trbl]{1,2})?-(sm|md|3xl)\b`,
  // All-caps labels and the wide letter-spacing that goes with them: captions
  // are sentence case at the Caption step (SVC-527 F2). A code shown in
  // capitals uppercases its value in JS instead.
  String.raw`\buppercase\b`,
  String.raw`\btracking-wide(r|st)?\b`,
  // Elevation outside the two levels (SVC-549): surface = flat, or shadow-sm
  // on a tappable card; raised = shadow-lg (cart pill, FAB, floating control)
  // or shadow-xl (sheet, dialog). shadow-none removes one. The token must
  // start the string or follow a space, a `:` variant or a `!`, so
  // drop-shadow-*, transition-shadow and CSS box-shadow never match.
  String.raw`(^|[\s:!])shadow(?!-(sm|lg|xl|none)(\s|$))`,
];

export default tseslint.config(
  {
    ignores: [
      "dist",
      "dist-mobile",
      // Marketing SPA build output. Gitignored (see .gitignore) but was
      // missing from the lint ignore list, so a local `build:marketing`
      // left behind bundle output that then failed prettier/no-explicit-any
      // rules on the next `npm run lint`.
      "dist-marketing",
      // Storybook static build (SVC-489). Same reasoning as dist-marketing:
      // gitignored but linting the minified bundle hangs.
      "storybook-static",
      ".output",
      ".vinxi",
      // Native project trees — ESLint walking these is what makes local
      // runs feel stuck. Nothing under them is TS/TSX we author anyway.
      "android",
      "ios",
      // Admin console (SVC-407) is its own app with its own eslint config,
      // dependencies and CI job; linting it from here would resolve its
      // imports against the consumer app's node_modules.
      "admin",
      "src/routeTree.gen.ts",
      // Generated from openapi-typescript (svc_connect.json). Regenerated on
      // every backend spec change — hand-lint would be a fight.
      "src/types/api.ts",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        {
          allowConstantExport: true,
          // Named non-component exports that we've decided are safe to sit
          // alongside components. The rule exists to keep HMR reliable —
          // these particular names are stable enough (shadcn primitives
          // rarely change; auth/router are edit-once files) that the HMR
          // downgrade to "remount instead of hot-swap" costs us nothing in
          // practice.
          //
          // Additions to this list should include a one-line justification
          // in the PR — the goal is a small, well-understood exception list,
          // not an ever-growing catch-all.
          allowExportNames: [
            // shadcn cva variants — used across the app for consistent styling,
            // paired with the component for import ergonomics.
            "badgeVariants",
            "buttonVariants",
            "toggleVariants",
            "navigationMenuTriggerStyle",
            // shadcn hooks bundled with their components in canonical shadcn.
            "useFormField",
            "useSidebar",
            // Our own auth + router utilities. Extracting to separate files
            // adds indirection without meaningful HMR benefit for files that
            // change once a quarter.
            "useAuth",
            // SVC-484: useAuth's non-throwing twin, same file, same reasoning.
            "useOptionalAuth",
            "getRouter",
            // Cart hook is co-located with CartProvider (mirrors the
            // auth-context.tsx pattern). Same reasoning: the provider file
            // is edit-once and the co-location keeps the API together.
            "useCart",
            // CategorySheet + ServiceSheet hooks are co-located with their
            // providers (SVC-290) — same co-location pattern, edit-once files.
            "useCategorySheet",
            "useServiceSheet",
            // SVC-375: the language hooks are co-located with LanguageProvider,
            // which owns the context they read. Same edit-once pattern.
            "useT",
            "useLanguage",
            // SVC-416: the pro-selection hook sits with ProSelectionProvider,
            // the same pattern as useServiceSheet.
            "useProSelection",
          ],
        },
      ],
      "@typescript-eslint/no-unused-vars": "off",
      // Blocking. The 18 preexisting `any`s were retyped against the
      // OpenAPI spec (openapi-typescript → src/types/api.ts) and the
      // Razorpay window shim. Any new `any` requires either a type or
      // an explicit `// eslint-disable-next-line ...` with a reason.
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  // SVC-375/376: the Pro app and the SP's own screens are translated, so a
  // literal string in their JSX is a string Hindi/Marathi readers will see in
  // English. Text children plus the attributes people read or hear; routes and
  // variants stay literal.
  {
    files: [
      "src/routes/pro/**/*.tsx",
      "src/components/pro/**/*.tsx",
      "src/routes/provider/**/*.tsx",
      "src/components/provider/**/*.tsx",
    ],
    ignores: ["**/*.test.tsx"],
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          "jsx-attributes": { include: ["aria-label", "label", "title", "placeholder", "alt"] },
        },
      ],
    },
  },
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/components/ui/**", "src/marketing/**", "**/*.test.*", "**/*.stories.*"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...DESIGN_BANNED.flatMap((pattern) => [
          { selector: `Literal[value=/${pattern}/]`, message: DESIGN_MESSAGE },
          { selector: `TemplateElement[value.raw=/${pattern}/]`, message: DESIGN_MESSAGE },
        ]),
      ],
    },
  },
  eslintPluginPrettier,
);
