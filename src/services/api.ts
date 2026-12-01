import { PropertyFile, PropertyStatus, ApplicantRequest } from '../types';
import { compressImageIfNeeded } from '../utils/imageCompression';

const BASE_URL = '/api';
const PASS_KEY = 'admin_password';

// ── رمز عبور مشاوران (فقط تا وقتی تب مرورگر باز است نگه داشته می‌شود) ──
export function hasAdminPassword(): boolean {
  try {
    return !!sessionStorage.getItem(PASS_KEY);
  } catch {
    return false;
  }
}

function storedPassword(): string {
  try {
    return sessionStorage.getItem(PASS_KEY) || '';
  } catch {
    return '';
  }
}

function clearAdminPassword() {
  try {
    sessionStorage.removeItem(PASS_KEY);
  } catch {
    // مهم نیست
  }
}

export function logoutAdmin() {
  clearAdminPassword();
}

export interface LoginResult {
  ok: boolean;
  message?: string;
}

// ورود مشاوران: رمز را می‌پرسد و با سرور بررسی می‌کند
export async function loginAdmin(): Promise<LoginResult> {
  if (hasAdminPassword()) return { ok: true };
  const entered = window.prompt('رمز عبور مشاوران را وارد کنید:') || '';
  if (!entered) return { ok: false, message: 'رمز وارد نشد.' };
  try {
    const res = await fetch(`${BASE_URL}/auth/check`, {
      headers: { 'X-Admin-Password': entered },
      cache: 'no-store',
    });
    if (res.ok) {
      sessionStorage.setItem(PASS_KEY, entered);
      return { ok: true };
    }
    if (res.status === 429) {
      return { ok: false, message: 'تلاش‌های ناموفق زیاد بود. ۱۵ دقیقه بعد دوباره امتحان کنید.' };
    }
    return { ok: false, message: 'رمز عبور اشتباه است.' };
  } catch {
    return { ok: false, message: 'خطا در ارتباط با سرور.' };
  }
}

// برای عملیات تغییر دهنده: اگر رمز ذخیره نشده باشد، می‌پرسد
function getAdminPassword(): string {
  let pass = storedPassword();
  if (!pass) {
    pass = window.prompt('رمز عبور بخش مدیریت را وارد کنید:') || '';
    if (pass) {
      try {
        sessionStorage.setItem(PASS_KEY, pass);
      } catch {
        // مهم نیست
      }
    }
  }
  return pass;
}

function authHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Admin-Password': getAdminPassword(),
  };
}

// برای خواندن اطلاعات: رمز را می‌فرستد ولی هرگز نمی‌پرسد
function readHeaders(): Record<string, string> {
  const pass = storedPassword();
  return pass ? { 'X-Admin-Password': pass } : {};
}

async function handleAuthError(response: Response) {
  if (response.status === 401) {
    clearAdminPassword();
  }
}

function authErrorMessage(response: Response, fallback: string, serverMessage?: string) {
  if (response.status === 401) return 'رمز عبور اشتباه است.';
  if (response.status === 429) return 'تلاش‌های ناموفق زیاد بود. ۱۵ دقیقه بعد دوباره امتحان کنید.';
  return serverMessage || fallback;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchProperties(): Promise<PropertyFile[]> {
  const response = await fetch(`${BASE_URL}/properties`, {
    headers: readHeaders(),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error('خطا در دریافت لیست فایل‌ها از سرور');
  }
  return response.json();
}

export async function fetchPropertyById(id: string): Promise<PropertyFile> {
  const response = await fetch(`${BASE_URL}/properties/${id}`, {
    headers: readHeaders(),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error('خطا در دریافت مشخصات فایل ملک');
  }
  return response.json();
}

export async function createPropertyFile(data: Partial<PropertyFile>): Promise<PropertyFile> {
  const response = await fetch(`${BASE_URL}/properties`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در ثبت فایل جدید', error.error));
  }
  return response.json();
}

export async function updatePropertyFile(id: string, data: Partial<PropertyFile>): Promise<PropertyFile> {
  const response = await fetch(`${BASE_URL}/properties/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در ویرایش فایل ملک', error.error));
  }
  return response.json();
}

export async function updatePropertyStatus(id: string, status: PropertyStatus): Promise<PropertyFile> {
  const response = await fetch(`${BASE_URL}/properties/${id}/status`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ status }),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در تغییر وضعیت ملک', error.error));
  }
  return response.json();
}

export async function deletePropertyFile(id: string): Promise<any> {
  const response = await fetch(`${BASE_URL}/properties/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در حذف فایل ملک و رسانه‌های مرتبط', error.error));
  }
  return response.json().catch(() => ({ success: true }));
}

// یک تلاش آپلود؛ در صورت خطای شبکه (نه خطای واقعی از سرور)، chance می‌دهیم دوباره تلاش کنیم
async function uploadSingleFile(file: File, auth: any): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('fileName', file.name);
  formData.append('publicKey', auth.publicKey);
  formData.append('signature', auth.signature);
  formData.append('expire', String(auth.expire));
  formData.append('token', auth.token);
  formData.append('useUniqueFileName', 'true');

  const response = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || 'خطا در آپلود رسانه');
  }
  const data = await response.json();
  return data.url;
}

const MAX_RETRIES = 3;

export async function uploadMediaFiles(
  files: File[],
  onProgress?: (done: number, total: number) => void
): Promise<string[]> {
  const authRes = await fetch(`${BASE_URL}/imagekit-auth`, { headers: authHeaders() });
  if (!authRes.ok) {
    await handleAuthError(authRes);
    throw new Error(authErrorMessage(authRes, 'خطا در دریافت مجوز آپلود'));
  }
  const auth = await authRes.json();

  const urls: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const isVideo = files[i].type.startsWith('video/');
    const file = await compressImageIfNeeded(files[i]);

    let lastError: any = null;
    let uploaded = false;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const url = await uploadSingleFile(file, auth);
        urls.push(url);
        uploaded = true;
        break;
      } catch (err: any) {
        lastError = err;
        // فقط برای خطاهای شبکه‌ای (نه خطای واقعی سرور) دوباره تلاش می‌کنیم
        const isNetworkError = err.message === 'Failed to fetch' || err.name === 'TypeError';
        if (attempt < MAX_RETRIES && isNetworkError) {
          await delay(1500 * attempt);
          continue;
        }
        break;
      }
    }

    if (!uploaded) {
      const hint = isVideo
        ? ' (احتمالاً حجم ویدیو زیاد است یا اتصال اینترنت قطع شده — سعی کنید ویدیو را فشرده‌تر کنید و دوباره امتحان کنید)'
        : '';
      throw new Error((lastError?.message || 'خطا در آپلود رسانه') + hint);
    }

    if (onProgress) onProgress(i + 1, files.length);
  }
  return urls;
}

export async function generateAiDescription(params: {
  title: string;
  region: string;
  area: number | string;
  bedrooms: number | string;
  category: string;
  propertyType: string;
  features?: string;
  price?: string;
}): Promise<string> {
  const response = await fetch(`${BASE_URL}/ai/enhance`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در نگارش هوشمند', error.error));
  }
  const data = await response.json();
  return data.enhancedDescription;
}

export async function addSamplePropertyFile(): Promise<PropertyFile[]> {
  const response = await fetch(`${BASE_URL}/properties/sample/add`, {
    method: 'POST',
    headers: authHeaders(),
  });
  if (!response.ok) {
    await handleAuthError(response);
    throw new Error(authErrorMessage(response, 'خطا در افزودن فایل نمونه'));
  }
  const data = await response.json();
  return data.properties;
}

// لیست خواهان‌ها فقط برای کسی که وارد شده است
export async function fetchApplicants(): Promise<ApplicantRequest[]> {
  if (!hasAdminPassword()) return [];
  const response = await fetch(`${BASE_URL}/applicants`, {
    headers: readHeaders(),
    cache: 'no-store',
  });
  if (!response.ok) {
    await handleAuthError(response);
    throw new Error('خطا در دریافت لیست خواهان‌ها از سرور');
  }
  return response.json();
}

export async function createApplicant(data: Partial<ApplicantRequest>): Promise<ApplicantRequest> {
  const response = await fetch(`${BASE_URL}/applicants`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در ثبت خواهان جدید', error.error));
  }
  return response.json();
}

export async function updateApplicant(id: string, data: Partial<ApplicantRequest>): Promise<ApplicantRequest> {
  const response = await fetch(`${BASE_URL}/applicants/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در ویرایش مشخصات خواهان', error.error));
  }
  return response.json();
}

export async function deleteApplicant(id: string): Promise<any> {
  const response = await fetch(`${BASE_URL}/applicants/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!response.ok) {
    await handleAuthError(response);
    const error = await response.json().catch(() => ({}));
    throw new Error(authErrorMessage(response, 'خطا در حذف خواهان', error.error));
  }
  return response.json().catch(() => ({ success: true }));
}
