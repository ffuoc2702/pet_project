import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import ts from 'typescript-eslint'

export default defineConfig(
  // components/ui do CLI của shadcn sinh ra; api-schema.d.ts sinh từ OpenAPI.
  globalIgnores(['dist', 'src/components/ui', 'src/lib/api-schema.d.ts']),
  js.configs.recommended,
  ts.configs.recommended,
  hooks.configs.flat.recommended,
)
