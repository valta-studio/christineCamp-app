// The browser ESM build ships untyped; @types/swagger-ui-dist only covers the
// Node entry point (which must not be bundled — it drags in fs/path).
declare module 'swagger-ui-dist/swagger-ui-es-bundle' {
  import type { SwaggerConfigs } from 'swagger-ui-dist';

  const SwaggerUI: (config: Partial<SwaggerConfigs> & { domNode?: Element | null }) => unknown;
  export default SwaggerUI;
}
