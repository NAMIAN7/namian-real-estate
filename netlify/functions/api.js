import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

// فقط از همین دامنه صدا زده می‌شود؛ بنابراین CORS باز (*) حذف شده است
const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: BASE_HEADERS });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  const text = await req.text();
  if (text.length > 2000000) throw new HttpError(413, 'حجم درخواست زیاد است');
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new HttpError(400, 'درخواست نامعتبر است');
  }
}

// ── رمز عبور: مقایسه امن + محدودیت حدس زدن ──
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

function safeEqual(a, b) {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

function securityStore() {
  return getStore('namian-security');
}

function clientKey(req, context) {
  const ip =
    (context && context.ip) ||
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  return 'fail-' + createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

// نتیجه: 'ok' (رمز درست) | 'none' (رمز نفرستاده) | 'wrong' (رمز غلط) | 'locked' (قفل موقت)
async function checkAuth(req, context) {
  const provided = req.headers.get('x-admin-password') || '';
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected || !provided) return 'none';

  const key = clientKey(req, context);
  const s = securityStore();
  let rec = null;
  try {
    rec = await s.get(key, { type: 'json' });
  } catch {
    rec = null;
  }
  const now = Date.now();
  if (rec && rec.lockedUntil && rec.lockedUntil > now) return 'locked';

  if (safeEqual(provided, expected)) {
    if (rec) {
      try {
        await s.delete(key);
      } catch {
        // مهم نیست
      }
    }
    return 'ok';
  }

  const fresh = rec && rec.firstAt && now - rec.firstAt < LOCK_MS;
  const count = fresh ? (rec.count || 0) + 1 : 1;
  const next = {
    count,
    firstAt: fresh ? rec.firstAt : now,
    lockedUntil: count >= MAX_FAILS ? now + LOCK_MS : 0,
  };
  try {
    await s.setJSON(key, next);
  } catch {
    // مهم نیست
  }
  return count >= MAX_FAILS ? 'locked' : 'wrong';
}

function deny(auth) {
  if (auth === 'locked') {
    return json({ error: 'تلاش‌های ناموفق زیاد بود. ۱۵ دقیقه بعد دوباره امتحان کنید.' }, 429);
  }
  return json({ error: 'رمز عبور اشتباه است یا وارد نشده.' }, 401);
}

// یادداشت خصوصی (نام و شماره مالک و...) فقط برای کسی که رمز را زده فرستاده می‌شود
function publicView(p) {
  const { privateNote, ...rest } = p;
  return rest;
}

const SAMPLE_PROPERTY = {
  id: 'sample-nmn-1042',
  code: 'NMN-1042',
  title: 'ویلای مدرن استخردار ۴۵۰ متری با روف گاردن اختصاصی - زعفرانیه',
  propertyType: 'ویلایی مدرن تریبلکس',
  category: 'خانه',
  region: 'زعفرانیه (بخش کوهپایه)',
  address: 'خیابان مقدس اردبیلی، خیابان الف، کوچه شفق، پلاک ۱۸',
  area: 450,
  price: '۴۸,۵۰۰,۰۰۰,۰۰۰ تومان (قابل معاوضه با آپارتمان در منطقه ۱)',
  width: '۱۶ متر بر اصلی خیابان ۱۴ متری',
  bedrooms: 4,
  floor: 'تریبلکس با روف گاردن مجهز و آسانسور داخلی',
  parking: 'دارد (۳ سندی بدون مزاحم با سقف بلند)',
  storage: 'دارد (۲۵ متر مربع انباری قفسه‌بندی شده در زیرزمین)',
  elevator: 'دارد (آسانسور هیدرولیک شیشه‌ای ۴ نفره داخل ویلا)',
  documentType: 'سند تک‌برگ ۶ دانگ شاهنشاهی، بدون ریشه و وقف',
  description: 'ویلای سوپر لوکس ۴۵۰ متری طراحی شده توسط معمار برجسته، دارای استخر چهار فصل سرپوشیده با سیستم تصفیه اتریشی، سونا خشک و بخار، سالن جیم مجهز، روف گاردن با آلاچیق و باربیکیو.',
  privateNote: '',
  status: 'active',
  photos: [
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
  ],
  videos: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function store() {
  return getStore('namian-properties');
}

async function readDatabase() {
  const s = store();
  const data = await s.get('db', { type: 'json' });
  if (!data || !Array.isArray(data)) {
    const initial = [SAMPLE_PROPERTY];
    await s.setJSON('db', initial);
    return initial;
  }
  return data;
}

async function writeDatabase(data) {
  await store().setJSON('db', data);
}

// ── خواهان‌ها (متقاضیان ملک) ──
function applicantsStore() {
  return getStore('namian-applicants');
}

async function readApplicants() {
  const s = applicantsStore();
  const data = await s.get('db', { type: 'json' });
  if (!data || !Array.isArray(data)) {
    await s.setJSON('db', []);
    return [];
  }
  return data;
}

async function writeApplicants(data) {
  await applicantsStore().setJSON('db', data);
}

const VALID_STATUSES = ['active', 'reserved', 'sold_inactive'];

export default async (req, context) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const url = new URL(req.url);
  let routePath = url.searchParams.get('path');
  if (!routePath) {
    routePath = url.pathname
      .replace(/^\/\.netlify\/functions\/api\/?/, '')
      .replace(/^\/api\/?/, '');
  }
  const segments = routePath.split('/').filter(Boolean);
  const method = req.method;

  try {
    // GET /api/health
    if (segments[0] === 'health') {
      return json({ status: 'ok', app: 'املاک نامیان - سیستم مدیریت فایل املاک' });
    }

    const auth = await checkAuth(req, context);
    const isAdmin = auth === 'ok';

    // هر درخواستی که چیزی را تغییر می‌دهد باید رمز صحیح داشته باشد
    const isWriteMethod = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method);
    if (isWriteMethod && !isAdmin) {
      return deny(auth);
    }

    // GET /api/auth/check  (برای ورود مشاوران)
    if (segments[0] === 'auth' && segments[1] === 'check' && method === 'GET') {
      return isAdmin ? json({ ok: true }) : deny(auth);
    }

    // ── مسیرهای خواهان‌ها (متقاضیان ملک): فقط با رمز ──
    if (segments[0] === 'applicants') {
      if (!isAdmin) return deny(auth);

      // /api/applicants/:id
      if (segments.length === 2) {
        const id = segments[1];
        const applicants = await readApplicants();
        const index = applicants.findIndex((a) => a.id === id);

        if (method === 'GET') {
          if (index === -1) return json({ error: 'خواهان مورد نظر یافت نشد' }, 404);
          return json(applicants[index]);
        }

        if (method === 'PUT') {
          if (index === -1) return json({ error: 'خواهان مورد نظر یافت نشد' }, 404);
          const body = await readJson(req);
          applicants[index] = {
            ...applicants[index],
            ...body,
            id: applicants[index].id,
            updatedAt: new Date().toISOString(),
          };
          await writeApplicants(applicants);
          return json(applicants[index]);
        }

        if (method === 'DELETE') {
          const target = applicants.find((a) => a.id === id);
          if (!target) return json({ error: 'خواهان مورد نظر یافت نشد' }, 404);
          const filtered = applicants.filter((a) => a.id !== id);
          await writeApplicants(filtered);
          return json({ success: true, id, message: 'خواهان با موفقیت حذف شد.' });
        }
      }

      // /api/applicants (list / create)
      if (segments.length === 1) {
        if (method === 'GET') {
          const applicants = await readApplicants();
          return json(applicants);
        }
        if (method === 'POST') {
          const body = await readJson(req);
          const applicants = await readApplicants();
          const newApplicant = {
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            ...body,
            id: `kh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          };
          applicants.unshift(newApplicant);
          await writeApplicants(applicants);
          return json(newApplicant, 201);
        }
      }

      return json({ error: 'Not found' }, 404);
    }

    if (segments[0] !== 'properties') {
      return json({ error: 'Not found' }, 404);
    }

    // POST /api/properties/sample/add
    if (segments[1] === 'sample' && segments[2] === 'add' && method === 'POST') {
      const properties = await readDatabase();
      const exists = properties.some((p) => p.id === SAMPLE_PROPERTY.id);
      if (!exists) {
        properties.unshift(SAMPLE_PROPERTY);
        await writeDatabase(properties);
      }
      return json({ success: true, properties });
    }

    // /api/properties/:id/status (PATCH)
    if (segments.length === 3 && segments[2] === 'status' && method === 'PATCH') {
      const id = segments[1];
      const body = await readJson(req);
      const { status } = body;
      if (!VALID_STATUSES.includes(status)) {
        return json({ error: 'وضعیت نامعتبر است' }, 400);
      }
      const properties = await readDatabase();
      const index = properties.findIndex((p) => p.id === id);
      if (index === -1) return json({ error: 'فایل مورد نظر یافت نشد' }, 404);
      properties[index].status = status;
      properties[index].updatedAt = new Date().toISOString();
      await writeDatabase(properties);
      return json(properties[index]);
    }

    // /api/properties/:id
    if (segments.length === 2) {
      const id = segments[1];
      const properties = await readDatabase();
      const index = properties.findIndex((p) => p.id === id);

      if (method === 'GET') {
        if (index === -1) return json({ error: 'فایل مورد نظر یافت نشد' }, 404);
        return json(isAdmin ? properties[index] : publicView(properties[index]));
      }

      if (method === 'PUT') {
        if (index === -1) return json({ error: 'فایل مورد نظر یافت نشد' }, 404);
        const body = await readJson(req);
        properties[index] = {
          ...properties[index],
          ...body,
          id: properties[index].id,
          updatedAt: new Date().toISOString(),
        };
        await writeDatabase(properties);
        return json(properties[index]);
      }

      if (method === 'DELETE') {
        const target = properties.find((p) => p.id === id);
        if (!target) return json({ error: 'فایل مورد نظر در دیتابیس یافت نشد.' }, 404);
        const filtered = properties.filter((p) => p.id !== id);
        await writeDatabase(filtered);
        return json({
          success: true,
          id,
          message: 'فایل ملک با موفقیت حذف شد.',
        });
      }
    }

    // /api/properties (list / create)
    if (segments.length === 1) {
      if (method === 'GET') {
        const properties = await readDatabase();
        return json(isAdmin ? properties : properties.map(publicView));
      }
      if (method === 'POST') {
        const body = await readJson(req);
        const properties = await readDatabase();
        const newProperty = {
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          photos: [],
          videos: [],
          ...body,
          id: `nmn-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          status: VALID_STATUSES.includes(body.status) ? body.status : 'active',
        };
        properties.unshift(newProperty);
        await writeDatabase(properties);
        return json(newProperty, 201);
      }
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    if (err instanceof HttpError) {
      return json({ error: err.message }, err.status);
    }
    console.error('API error:', err);
    return json({ error: 'خطای داخلی سرور' }, 500);
  }
};
