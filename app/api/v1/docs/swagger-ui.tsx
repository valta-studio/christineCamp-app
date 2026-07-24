'use client';

import { useEffect, useRef } from 'react';
import 'swagger-ui-dist/swagger-ui.css';

/**
 * Self-hosted Swagger UI (bundled from node_modules, no CDN — Hard Rule 6:
 * nothing loads from outside our infrastructure). Renders /api/v1/openapi.json.
 */
export function SwaggerUi() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // browser build only — the package's main entry drags in Node fs/path
      const { default: SwaggerUI } = await import('swagger-ui-dist/swagger-ui-es-bundle');
      if (cancelled || !containerRef.current) return;
      SwaggerUI({
        url: '/api/v1/openapi.json',
        domNode: containerRef.current,
        deepLinking: true,
        tryItOutEnabled: true,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return <div ref={containerRef} data-testid="swagger-ui" />;
}
