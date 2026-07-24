import type { Server } from 'node:http';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import express from 'express';
import { checkBasicAuth } from './basic-auth';
import { ALL_QUEUES } from './queues';

/**
 * bull-board queue dashboard, served from the worker process behind HTTP
 * Basic auth. Ops-only surface (no guest data beyond job payload ids); in dev
 * it is reachable on QUEUE_UI_PORT, in prod it stays internal unless Caddy
 * explicitly proxies it.
 */
export function startQueueDashboard(): Server | null {
  const user = process.env.QUEUE_UI_USER;
  const password = process.env.QUEUE_UI_PASSWORD;
  if (!user || !password) {
    console.log('[worker] queue dashboard disabled (QUEUE_UI_USER/QUEUE_UI_PASSWORD not set)');
    return null;
  }

  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath('/queues');
  createBullBoard({
    queues: ALL_QUEUES.map((q) => new BullMQAdapter(q)),
    serverAdapter,
  });

  const app = express();
  app.use((req, res, next) => {
    if (checkBasicAuth(req.headers.authorization, user, password)) return next();
    res.set('WWW-Authenticate', 'Basic realm="campreg-queues"');
    res.status(401).send('Authentication required');
  });
  app.use('/queues', serverAdapter.getRouter());
  app.get('/', (_req, res) => res.redirect('/queues'));

  // Fixed container port; the host side is mapped via QUEUE_UI_PORT in compose
  // (same host-port-override pattern as APP_PORT / MINIO_PORT).
  const server = app.listen(3010, () => {
    console.log('[worker] queue dashboard on :3010/queues (basic auth)');
  });
  return server;
}
