/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `research` のとき研究版(`vite --mode research`、`.env.research`)。未定義なら公開版。 */
  readonly VITE_EDITION?: string;
}
