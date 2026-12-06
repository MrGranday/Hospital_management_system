import next from "eslint-config-next";

const config = [
  ...next,
  {
    rules: {
      "no-console": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/_legacy/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/_legacy", "@/_legacy/**"],
              message:
                "Production code must never import from @/_legacy. Use @/types/domain or real server data.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/_legacy", "@/_legacy/**", "@/features/*/components/**"],
              message:
                "Respect modular monolith boundaries: do not import @/_legacy or another module's UI components.",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "dist/**",
      "next-env.d.ts",
      "**/*.orig",
    ],
  },
];

export default config;
