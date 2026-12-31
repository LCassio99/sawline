/**
 * End to end against real PostgreSQL + Redis: tenant isolation, roles, and the full job flow.
 * Run: docker compose up -d && pnpm --filter @sawline/api test:e2e
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';

describe('Tenancy & access control (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2)}@test.dev`;

  async function workshop(name: string) {
    const res = await http().post('/api/auth/register').send({ workshopName: name, name: 'Owner', email: unique(), password: 'Passw0rd!23' }).expect(201);
    return res.body.accessToken as string;
  }
  const material = { name: 'MDF', thicknessMm: 18, sheetWidth: 2750, sheetHeight: 1850, pricePerSheet: 80 };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('requires a token everywhere except auth and health', async () => {
    await http().get('/api/health').expect(200);
    await http().get('/api/projects').expect(401);
  });

  it("never shows one workshop's data to another (404, not 403)", async () => {
    const a = await workshop('Shop A');
    const b = await workshop('Shop B');
    const m = await http().post('/api/materials').set(auth(a)).send(material).expect(201);
    const p = await http().post('/api/projects').set(auth(a)).send({ name: 'Kitchen', customer: 'Ana' }).expect(201);

    await http().get(`/api/projects/${p.body.id}`).set(auth(b)).expect(404);
    expect((await http().get('/api/materials').set(auth(b)).expect(200)).body).toEqual([]);
    // Shop B can't attach Shop A's material to its own project either.
    const pb = await http().post('/api/projects').set(auth(b)).send({ name: 'Wardrobe', customer: 'Carlos' }).expect(201);
    await http().put(`/api/projects/${pb.body.id}/parts`).set(auth(b))
      .send({ parts: [{ materialId: m.body.id, label: 'Side', width: 700, height: 500, quantity: 1, keepGrain: false, edgeLong: 0, edgeShort: 0 }] })
      .expect(400);
  });

  it('keeps operators out of owner-only routes', async () => {
    const owner = await workshop('Shop C');
    const email = unique();
    await http().post('/api/workshop/users').set(auth(owner)).send({ name: 'Op', email, password: 'Passw0rd!23', role: 'OPERATOR' }).expect(201);
    const op = (await http().post('/api/auth/login').send({ email, password: 'Passw0rd!23' }).expect(200)).body.accessToken;
    await http().post('/api/materials').set(auth(op)).send(material).expect(403);
    await http().get('/api/projects').set(auth(op)).expect(403);
  });

  it('rejects role escalation through registration', async () => {
    await http().post('/api/auth/register').send({ workshopName: 'X', name: 'X', email: unique(), password: 'Passw0rd!23', role: 'OWNER' }).expect(400);
  });

  it('runs the whole job: queue → plan → labels → shop floor → locked', async () => {
    const owner = await workshop('Shop D');
    const m = (await http().post('/api/materials').set(auth(owner)).send(material).expect(201)).body;
    const p = (await http().post('/api/projects').set(auth(owner)).send({ name: 'Kitchen', customer: 'Ana' }).expect(201)).body;
    const part = { materialId: m.id, label: 'Side', width: 720, height: 560, quantity: 3, keepGrain: false, edgeLong: 1, edgeShort: 0 };
    await http().put(`/api/projects/${p.id}/parts`).set(auth(owner)).send({ parts: [part] }).expect(200);

    const queued = (await http().post(`/api/projects/${p.id}/plans`).set(auth(owner)).expect(201)).body;
    let plan = queued;
    for (let i = 0; i < 50 && plan.status !== 'DONE' && plan.status !== 'FAILED'; i++) {
      await new Promise((r) => setTimeout(r, 200));
      plan = (await http().get(`/api/plans/${queued.id}`).set(auth(owner)).expect(200)).body;
    }
    expect(plan.status).toBe('DONE');
    expect(plan.result.totals.pieces).toBe(3);
    expect(plan.production).toEqual({ total: 3, cut: 0 });

    const pdf = await http().get(`/api/plans/${plan.id}/labels.pdf`).set(auth(owner)).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');

    const pieces = (await http().get(`/api/plans/${plan.id}/pieces`).set(auth(owner)).expect(200)).body;
    const scan = (await http().post('/api/shopfloor/scan').set(auth(owner)).send({ code: pieces[0].code }).expect(200)).body;
    expect(scan.progress).toEqual({ done: 1, total: 3 });
    expect((await http().post('/api/shopfloor/scan').set(auth(owner)).send({ code: pieces[0].code }).expect(200)).body.alreadyCut).toBe(true);

    // Once the saw has started, the plan and its parts are frozen.
    await http().put(`/api/projects/${p.id}/parts`).set(auth(owner)).send({ parts: [part] }).expect(409);
    await http().post(`/api/projects/${p.id}/plans`).set(auth(owner)).expect(409);

    // Another workshop can't scan these labels.
    const other = await workshop('Shop E');
    await http().post('/api/shopfloor/scan').set(auth(other)).send({ code: pieces[1].code }).expect(404);
  });
});
