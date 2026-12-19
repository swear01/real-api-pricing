// web/src/domain.ts reads import.meta.env (provided by Vite in the website build).
// The CLI type-checks that shared file without Vite's client types, so declare the
// part it uses; at CLI runtime import.meta.env is undefined and the code falls back to "/".
interface ImportMetaEnv {
  readonly BASE_URL?: string;
}
interface ImportMeta {
  readonly env?: ImportMetaEnv;
}
