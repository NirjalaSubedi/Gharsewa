import { Bell, Flag, X } from 'lucide-react';
import { toast, ToastContainer, type Id } from 'react-toastify';
import { useEffect, useState, type FormEvent } from 'react';
import AdminNavbar, { type AdminSection } from '../components/AdminNavbar.js';
import AdminBookingsSection from './AdminBookingsSection.js';
import 'react-toastify/dist/ReactToastify.css';

type AdminUser = {
  id: number;
  email: string;
  role: 'taker' | 'provider' | 'admin';
  location: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  is_email_verified: boolean;
  is_blocked: boolean;
  is_deleted: boolean;
  verification_status: string | null;
  rejection_reason: string | null;
  citizenship_front_url: string | null;
  citizenship_back_url: string | null;
  citizenship_created_at: string | null;
  citizenship_updated_at: string | null;
  created_at: string | null;
  last_login_at: string | null;
};

type AdminUsersResponse = {
  users: AdminUser[];
  pagination: {
    total: number;
  };
};

type AdminCategory = {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
};

type AdminProviderReport = {
  id: number;
  provider_id: number;
  provider_name: string;
  provider_is_blocked: boolean;
  provider_is_deleted: boolean;
  reporter_name: string;
  reporter_email: string;
  reason: string;
  created_at: string;
};

type AdminProviderReportsResponse = {
  reports: AdminProviderReport[];
  total: number;
};

function isAdminUser(value: unknown): value is AdminUser {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === 'number' &&
    typeof user.email === 'string' &&
    (user.role === 'taker' || user.role === 'provider' || user.role === 'admin') &&
    (typeof user.location === 'string' || user.location === null) &&
    (typeof user.latitude === 'number' || typeof user.latitude === 'string' || user.latitude === null) &&
    (typeof user.longitude === 'number' || typeof user.longitude === 'string' || user.longitude === null) &&
    typeof user.is_email_verified === 'boolean' &&
    typeof user.is_blocked === 'boolean' &&
    typeof user.is_deleted === 'boolean' &&
    (typeof user.verification_status === 'string' || user.verification_status === null) &&
    (typeof user.rejection_reason === 'string' || user.rejection_reason === null) &&
    (typeof user.citizenship_front_url === 'string' || user.citizenship_front_url === null) &&
    (typeof user.citizenship_back_url === 'string' || user.citizenship_back_url === null) &&
    (typeof user.citizenship_created_at === 'string' || user.citizenship_created_at === null) &&
    (typeof user.citizenship_updated_at === 'string' || user.citizenship_updated_at === null) &&
    (typeof user.created_at === 'string' || user.created_at === null) &&
    (typeof user.last_login_at === 'string' || user.last_login_at === null)
  );
}

function isAdminCategory(value: unknown): value is AdminCategory {
  if (typeof value !== 'object' || value === null) return false;
  const category = value as Record<string, unknown>;
  return (
    typeof category.id === 'number' &&
    typeof category.name === 'string' &&
    (typeof category.description === 'string' || category.description === null) &&
    typeof category.is_active === 'boolean' &&
    typeof category.created_at === 'string'
  );
}

function isAdminUsersResponse(value: unknown): value is AdminUsersResponse {
  if (typeof value !== 'object' || value === null || !('users' in value) || !('pagination' in value)) {
    return false;
  }

  const response = value as { users: unknown; pagination: unknown };
  if (!Array.isArray(response.users) || !response.users.every(isAdminUser)) return false;
  if (typeof response.pagination !== 'object' || response.pagination === null) return false;
  return typeof (response.pagination as { total?: unknown }).total === 'number';
}

function isAdminCategoriesResponse(value: unknown): value is { categories: AdminCategory[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'categories' in value &&
    Array.isArray(value.categories) &&
    value.categories.every(isAdminCategory)
  );
}

function isAdminProviderReport(value: unknown): value is AdminProviderReport {
  if (typeof value !== 'object' || value === null) return false;
  const report = value as Record<string, unknown>;
  return (
    typeof report.id === 'number' &&
    typeof report.provider_id === 'number' &&
    typeof report.provider_name === 'string' &&
    typeof report.provider_is_blocked === 'boolean' &&
    typeof report.provider_is_deleted === 'boolean' &&
    typeof report.reporter_name === 'string' &&
    typeof report.reporter_email === 'string' &&
    typeof report.reason === 'string' &&
    typeof report.created_at === 'string'
  );
}

function isAdminProviderReportsResponse(value: unknown): value is AdminProviderReportsResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'reports' in value &&
    'total' in value &&
    Array.isArray(value.reports) &&
    value.reports.every(isAdminProviderReport) &&
    typeof value.total === 'number'
  );
}

function getApiError(value: unknown, fallback: string): string {
  return typeof value === 'object' && value !== null && 'error' in value
    ? String(value.error)
    : fallback;
}

function confirmAdminAction(
  title: string,
  description: string,
  confirmLabel: string
): Promise<boolean> {
  let resolveConfirmation: (confirmed: boolean) => void = () => {};
  let toastId: Id;

  const confirmation = new Promise<boolean>((resolve) => {
    resolveConfirmation = resolve;
  });
  const finish = (confirmed: boolean) => {
    resolveConfirmation(confirmed);
    toast.dismiss(toastId);
  };

  toastId = toast(
    <div className="space-y-3">
      <div>
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => finish(false)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => finish(true)}
          className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700"
        >
          {confirmLabel}
        </button>
      </div>
    </div>,
    {
      position: 'top-center',
      autoClose: false,
      closeButton: false,
      closeOnClick: false,
      draggable: false,
      onClose: () => resolveConfirmation(false)
    }
  );

  return confirmation;
}

function CitizenshipPhoto({ imageUrl, label }: { imageUrl: string | null; label: string }) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    setResolvedUrl(null);
    setLoadError('');
    if (!imageUrl) return;

    if (imageUrl.startsWith('https://')) {
      setResolvedUrl(imageUrl);
      return;
    }

    if (!/^\/api\/admin\/provider-citizenship\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(imageUrl)) {
      setLoadError('Unsupported citizenship photo URL.');
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;

    async function loadPhoto() {
      const token = localStorage.getItem('gharsewaToken');
      if (!token) throw new Error('Admin session expired. Sign in again.');

      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}${imageUrl}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(`Unable to load photo (HTTP ${response.status})`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType?.startsWith('image/')) {
        throw new Error('The stored citizenship file is not an image.');
      }

      objectUrl = URL.createObjectURL(await response.blob());
      if (!controller.signal.aborted) setResolvedUrl(objectUrl);
    }

    void loadPhoto().catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setLoadError(error instanceof Error ? error.message : 'Unable to load citizenship photo.');
      }
    });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageUrl]);

  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-semibold text-slate-700">{label}</figcaption>
      <div className="mt-2 flex min-h-40 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
        {!imageUrl ? (
          <p className="text-sm text-slate-500">No photo on file.</p>
        ) : loadError ? (
          <p role="alert" className="text-sm text-red-700">{loadError}</p>
        ) : resolvedUrl ? (
          <img
            src={resolvedUrl}
            alt={label}
            className="max-h-72 w-full object-contain"
            onError={() => {
              setResolvedUrl(null);
              setLoadError('Unable to display citizenship photo.');
            }}
          />
        ) : (
          <p role="status" className="text-sm text-slate-500">Loading photo...</p>
        )}
      </div>
    </figure>
  );
}

export default function AdminDashboard() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [providerReports, setProviderReports] = useState<AdminProviderReport[]>([]);
  const [totalProviderReports, setTotalProviderReports] = useState(0);
  const [providerReportsError, setProviderReportsError] = useState('');
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalTakers, setTotalTakers] = useState(0);
  const [totalProviders, setTotalProviders] = useState(0);
  const [accountRole, setAccountRole] = useState<'taker' | 'provider' | null>(null);
  const [expandedAccountId, setExpandedAccountId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyProviderId, setBusyProviderId] = useState<number | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<number | null>(null);
  const [busyCategoryId, setBusyCategoryId] = useState<number | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [activeSection, setActiveSection] = useState<AdminSection>('overview');

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem('gharsewaToken');
    const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

    async function loadDashboard() {
      if (!token) {
        window.location.replace('/signin');
        return;
      }

      try {
        const profileResponse = await fetch(`${apiBaseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        const profile: unknown = await profileResponse.json();
        if (!profileResponse.ok) {
          throw new Error(getApiError(profile, `Unable to verify admin access (HTTP ${profileResponse.status})`));
        }
        if (typeof profile !== 'object' || profile === null || !('role' in profile)) {
          throw new Error('Invalid profile response from the server');
        }
        if (profile.role !== 'admin') {
          window.location.replace('/');
          return;
        }

        const headers = { Authorization: `Bearer ${token}` };
        const [takersResponse, providersResponse, allUsersResponse, categoriesResponse] = await Promise.all([
          fetch(`${apiBaseUrl}/api/admin/users?page=1&limit=100&role=taker`, { headers, signal: controller.signal }),
          fetch(`${apiBaseUrl}/api/admin/users?page=1&limit=100&role=provider`, { headers, signal: controller.signal }),
          fetch(`${apiBaseUrl}/api/admin/users?page=1&limit=1`, { headers, signal: controller.signal }),
          fetch(`${apiBaseUrl}/api/admin/categories`, { headers, signal: controller.signal })
        ]);
        const [takersPayload, providersPayload, allUsersPayload, categoriesPayload]:
          [unknown, unknown, unknown, unknown] =
          await Promise.all([
          takersResponse.json(),
          providersResponse.json(),
          allUsersResponse.json(),
          categoriesResponse.json()
        ]);
        if (!takersResponse.ok) {
          throw new Error(getApiError(takersPayload, `Unable to load taker accounts (HTTP ${takersResponse.status})`));
        }
        if (!isAdminUsersResponse(takersPayload)) {
          throw new Error('Invalid taker accounts response from the server');
        }
        if (!providersResponse.ok) {
          throw new Error(getApiError(providersPayload, `Unable to load provider accounts (HTTP ${providersResponse.status})`));
        }
        if (!isAdminUsersResponse(providersPayload)) {
          throw new Error('Invalid provider accounts response from the server');
        }
        if (!allUsersResponse.ok) {
          throw new Error(getApiError(allUsersPayload, `Unable to load account total (HTTP ${allUsersResponse.status})`));
        }
        if (!isAdminUsersResponse(allUsersPayload)) {
          throw new Error('Invalid account total response from the server');
        }
        if (!categoriesResponse.ok) {
          throw new Error(getApiError(categoriesPayload, `Unable to load categories (HTTP ${categoriesResponse.status})`));
        }
        if (!isAdminCategoriesResponse(categoriesPayload)) {
          throw new Error('Invalid categories response from the server');
        }
        setUsers([...takersPayload.users, ...providersPayload.users]);
        setTotalTakers(takersPayload.pagination.total);
        setTotalProviders(providersPayload.pagination.total);
        setTotalUsers(allUsersPayload.pagination.total);
        setCategories(categoriesPayload.categories);

        try {
          const reportsResponse = await fetch(`${apiBaseUrl}/api/admin/provider-reports`, {
            headers,
            signal: controller.signal
          });
          const reportsPayload: unknown = await reportsResponse.json();
          if (!reportsResponse.ok) {
            throw new Error(
              getApiError(reportsPayload, `Unable to load provider reports (HTTP ${reportsResponse.status})`)
            );
          }
          if (!isAdminProviderReportsResponse(reportsPayload)) {
            throw new Error('Invalid provider reports response from the server');
          }
          setProviderReports(reportsPayload.reports);
          setTotalProviderReports(reportsPayload.total);
          setProviderReportsError('');
        } catch (reportsError) {
          if (!controller.signal.aborted) {
            setProviderReportsError(
              reportsError instanceof Error ? reportsError.message : 'Unable to load provider reports.'
            );
          }
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          toast.error(loadError instanceof Error ? loadError.message : 'Unable to load admin dashboard');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadDashboard();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (loading || activeSection !== 'overview') return;
    const token = localStorage.getItem('gharsewaToken');
    if (!token) return;

    const controller = new AbortController();
    const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
    let requestInFlight = false;

    async function refreshProviderReports() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/provider-reports`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(getApiError(payload, `Unable to refresh provider reports (HTTP ${response.status})`));
        }
        if (!isAdminProviderReportsResponse(payload)) {
          throw new Error('Invalid provider reports response from the server');
        }
        setProviderReports(payload.reports);
        setTotalProviderReports(payload.total);
        setProviderReportsError('');
      } catch (failure) {
        if (!controller.signal.aborted) {
          setProviderReportsError(
            failure instanceof Error ? failure.message : 'Unable to refresh provider reports.'
          );
        }
      } finally {
        requestInFlight = false;
      }
    }

    const intervalId = window.setInterval(() => void refreshProviderReports(), 10000);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [activeSection, loading]);

  async function setProviderVerification(userId: number, status: 'approved' | 'rejected') {
    const rejectionReason =
      status === 'rejected' ? window.prompt('Enter a reason for rejecting this provider:')?.trim() : undefined;
    if (status === 'rejected' && !rejectionReason) return;

    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }

    setBusyProviderId(userId);
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/admin/providers/${userId}/verification`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status, ...(rejectionReason ? { rejectionReason } : {}) })
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getApiError(payload, `Unable to update provider (HTTP ${response.status})`));
      }

      setUsers((currentUsers) =>
        currentUsers.map((user) =>
          user.id === userId ? { ...user, verification_status: status } : user
        )
      );
      toast.success(`Provider ${status}.`);
    } catch (updateError) {
      toast.error(updateError instanceof Error ? updateError.message : 'Unable to update provider');
    } finally {
      setBusyProviderId(null);
    }
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }

    setIsCreatingCategory(true);
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/admin/categories`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: categoryName,
          description: categoryDescription
        })
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getApiError(payload, `Unable to add category (HTTP ${response.status})`));
      }
      const createdCategory =
        typeof payload === 'object' && payload !== null && 'category' in payload
          ? payload.category
          : undefined;
      if (!isAdminCategory(createdCategory)) {
        throw new Error('Invalid category response from the server');
      }

      setCategories((currentCategories) => [...currentCategories, createdCategory]);
      setCategoryName('');
      setCategoryDescription('');
      toast.success(`"${createdCategory.name}" category added.`);
    } catch (createError) {
      toast.error(createError instanceof Error ? createError.message : 'Unable to add category');
    } finally {
      setIsCreatingCategory(false);
    }
  }

  async function deleteCategory(category: AdminCategory) {
    if (
      !(await confirmAdminAction(
        `Delete "${category.name}"?`,
        'This permanently deletes the category and clears provider assignments to it.',
        'Delete'
      ))
    ) return;

    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }

    setBusyCategoryId(category.id);
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/admin/categories/${category.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getApiError(payload, `Unable to delete category (HTTP ${response.status})`));
      }
      const deletedCategory =
        typeof payload === 'object' && payload !== null && 'category' in payload
          ? payload.category
          : undefined;
      if (
        !isAdminCategory(deletedCategory) ||
        deletedCategory.id !== category.id
      ) {
        throw new Error('Invalid category response from the server');
      }

      setCategories((currentCategories) =>
        currentCategories.filter((currentCategory) => currentCategory.id !== category.id)
      );
      toast.success(`"${category.name}" category permanently deleted.`);
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : 'Unable to delete category');
    } finally {
      setBusyCategoryId(null);
    }
  }

  async function setProviderBlocked(userId: number, blocked: boolean) {
    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }

    setBusyAccountId(userId);
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/admin/providers/${userId}/block`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ blocked })
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getApiError(payload, `Unable to ${blocked ? 'block' : 'unblock'} provider (HTTP ${response.status})`));
      }

      const provider =
        typeof payload === 'object' && payload !== null && 'provider' in payload
          ? payload.provider
          : undefined;
      if (
        typeof provider !== 'object' ||
        provider === null ||
        !('id' in provider) ||
        provider.id !== userId ||
        !('is_blocked' in provider) ||
        provider.is_blocked !== blocked
      ) {
        throw new Error('Invalid provider response from the server');
      }

      setUsers((currentUsers) =>
        currentUsers.map((user) => (user.id === userId ? { ...user, is_blocked: blocked } : user))
      );
      setProviderReports((currentReports) =>
        currentReports.map((report) =>
          report.provider_id === userId
            ? { ...report, provider_is_blocked: blocked }
            : report
        )
      );
      toast.success(blocked ? 'Provider account blocked.' : 'Provider account unblocked.');
    } catch (blockError) {
      toast.error(blockError instanceof Error ? blockError.message : 'Unable to update provider access');
    } finally {
      setBusyAccountId(null);
    }
  }

  async function deleteProvider(user: AdminUser) {
    if (
      !(await confirmAdminAction(
        `Delete ${user.email}?`,
        'This permanently deletes the provider, related bookings and messages, and uploaded citizenship photos. This cannot be undone.',
        'Delete provider'
      ))
    ) return;

    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }

    setBusyAccountId(user.id);
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/admin/providers/${user.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getApiError(payload, `Unable to delete provider (HTTP ${response.status})`));
      }

      const deletedProvider =
        typeof payload === 'object' && payload !== null && 'provider' in payload
          ? payload.provider
          : undefined;
      if (
        typeof deletedProvider !== 'object' ||
        deletedProvider === null ||
        !('id' in deletedProvider) ||
        deletedProvider.id !== user.id
      ) {
        throw new Error('Invalid provider response from the server');
      }

      setUsers((currentUsers) => currentUsers.filter((currentUser) => currentUser.id !== user.id));
      setTotalProviders((currentTotal) => Math.max(0, currentTotal - 1));
      setTotalUsers((currentTotal) => Math.max(0, currentTotal - 1));
      const cleanupWarning =
        typeof payload === 'object' &&
        payload !== null &&
        'cleanupWarning' in payload &&
        typeof payload.cleanupWarning === 'string'
          ? payload.cleanupWarning
          : null;
      if (cleanupWarning) {
        toast.warn(cleanupWarning);
      } else {
        toast.success('Provider permanently deleted.');
      }
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : 'Unable to delete provider');
    } finally {
      setBusyAccountId(null);
    }
  }

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.assign('/signin');
  }

  const pendingProviders = users.filter(
    (user) => user.role === 'provider' && !user.is_deleted && user.verification_status === 'pending'
  );
  const selectedAccounts = accountRole ? users.filter((user) => user.role === accountRole) : [];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 md:flex">
      <ToastContainer
        position="bottom-right"
        autoClose={3500}
        closeOnClick={false}
        pauseOnHover
        theme="light"
      />
      <AdminNavbar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onSignOut={signOut}
      />
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {activeSection === 'overview' && (
            <>
              <section className="mb-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Registered accounts</p>
                  <p className="mt-2 text-3xl font-bold">{loading ? '—' : totalUsers}</p>
                </div>
                {!loading && pendingProviders.length > 0 && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="inline-flex w-fit items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
                  >
                    <Bell size={16} aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold">Pending provider reviews</p>
                      <p className="text-xs text-amber-700">Needs your attention</p>
                    </div>
                    <span className="rounded-full bg-amber-200 px-2.5 py-1 text-sm font-bold text-amber-900">
                      {pendingProviders.length}
                    </span>
                  </div>
                )}
              </section>
              <section aria-label="Provider reports" className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                      <Flag size={19} aria-hidden="true" className="text-red-600" />
                      Reported providers
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">Recent reports submitted by customers.</p>
                  </div>
                  <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-bold text-red-700">
                    {totalProviderReports} total
                  </span>
                </div>
                {providerReportsError && (
                  <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {providerReportsError}
                  </p>
                )}
                {loading ? (
                  <p role="status" className="mt-4 text-sm text-slate-500">Loading reports...</p>
                ) : providerReports.length === 0 ? (
                  <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                    No provider reports have been submitted.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {providerReports.slice(0, 10).map((report) => (
                      <li key={report.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                          <p className="font-semibold text-slate-900">
                            {report.provider_name}
                            <span className="ml-2 text-xs font-normal text-slate-500">
                              Provider #{report.provider_id}
                            </span>
                          </p>
                          <time dateTime={report.created_at} className="text-xs text-slate-500">
                            {new Date(report.created_at).toLocaleString()}
                          </time>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Reported by {report.reporter_name} ({report.reporter_email})
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{report.reason}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <a
                            href={`/providers/${report.provider_id}`}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            View profile
                          </a>
                          {!report.provider_is_deleted && (
                            <button
                              type="button"
                              disabled={busyAccountId === report.provider_id}
                              onClick={() =>
                                void setProviderBlocked(report.provider_id, !report.provider_is_blocked)
                              }
                              className={`rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                                report.provider_is_blocked
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : 'bg-amber-600 hover:bg-amber-700'
                              }`}
                            >
                              {busyAccountId === report.provider_id
                                ? 'Updating...'
                                : report.provider_is_blocked
                                  ? 'Unblock provider'
                                  : 'Block provider'}
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}

          {activeSection === 'categories' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-bold">Provider categories</h2>
              <p className="mt-1 text-sm text-slate-600">Add categories providers can offer.</p>
              <form onSubmit={addCategory} className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
                <label className="sr-only" htmlFor="category-name">Category name</label>
                <input
                  id="category-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="Category name"
                  className="rounded-lg border border-slate-300 px-3 py-2.5"
                />
                <label className="sr-only" htmlFor="category-description">Description</label>
                <input
                  id="category-description"
                  type="text"
                  maxLength={1000}
                  value={categoryDescription}
                  onChange={(event) => setCategoryDescription(event.target.value)}
                  placeholder="Description (optional)"
                  className="rounded-lg border border-slate-300 px-3 py-2.5"
                />
                <button
                  type="submit"
                  disabled={isCreatingCategory}
                  className="rounded-lg bg-orange-600 px-4 py-2.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {isCreatingCategory ? 'Adding...' : 'Add category'}
                </button>
              </form>
              {categories.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">No categories found.</p>
              ) : (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {categories.map((category) => (
                    <li key={category.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-sm font-medium text-slate-800" title={category.description ?? undefined}>
                        {category.name}
                      </span>
                      {!category.is_active && (
                        <span className="text-xs font-medium text-slate-500">Inactive</span>
                      )}
                      <button
                        type="button"
                        disabled={busyCategoryId === category.id}
                        onClick={() => void deleteCategory(category)}
                        aria-label={busyCategoryId === category.id ? `Deleting ${category.name}` : `Delete ${category.name}`}
                        title={`Delete ${category.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {activeSection === 'accounts' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-lg font-bold">Accounts</h2>
                <p className="mt-1 text-sm text-slate-600">Choose account type to view account details.</p>
              </div>
              <div className="flex gap-2 border-b border-slate-200 px-5 py-3">
                <button
                  type="button"
                  aria-pressed={accountRole === 'taker'}
                  onClick={() => setAccountRole('taker')}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                    accountRole === 'taker'
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Takers ({totalTakers})
                </button>
                <button
                  type="button"
                  aria-pressed={accountRole === 'provider'}
                  onClick={() => setAccountRole('provider')}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                    accountRole === 'provider'
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Providers ({totalProviders})
                </button>
              </div>
              {loading ? (
                <p role="status" className="p-5 text-slate-600">Loading dashboard...</p>
              ) : !accountRole ? (
                <p className="p-5 text-slate-600">Select Takers or Providers to view their accounts.</p>
              ) : selectedAccounts.length === 0 ? (
                <p className="p-5 text-slate-600">No {accountRole} accounts found.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {selectedAccounts.map((user) => {
                    const details: Array<[string, string | number | null]> = [
                      ['Account ID', user.id],
                      ['Email', user.email],
                      ['Account type', user.role],
                      ['Email verified', user.is_email_verified ? 'Yes' : 'No'],
                      ['Location', user.location],
                      ['Latitude', user.latitude],
                      ['Longitude', user.longitude],
                      ['Joined', user.created_at ? new Date(user.created_at).toLocaleString() : null],
                      ['Last login', user.last_login_at ? new Date(user.last_login_at).toLocaleString() : null]
                    ];

                    if (user.role === 'provider') {
                      details.push(
                        ['Provider verification', user.verification_status],
                        ['Rejection reason', user.rejection_reason],
                        ['Citizenship front photo', user.citizenship_front_url ? 'Available' : null],
                        ['Citizenship back photo', user.citizenship_back_url ? 'Available' : null],
                        [
                          'Citizenship submitted',
                          user.citizenship_created_at
                            ? new Date(user.citizenship_created_at).toLocaleString()
                            : null
                        ],
                        [
                          'Citizenship updated',
                          user.citizenship_updated_at
                            ? new Date(user.citizenship_updated_at).toLocaleString()
                            : null
                        ],
                        ['Blocked', user.is_blocked ? 'Yes' : 'No'],
                        ['Deleted', user.is_deleted ? 'Yes' : 'No']
                      );
                    }

                    return (
                      <details
                        key={user.id}
                        className="group"
                        onToggle={(event) => {
                          const isOpen = event.currentTarget.open;
                          setExpandedAccountId((currentId) =>
                            isOpen ? user.id : currentId === user.id ? null : currentId
                          );
                        }}
                      >
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
                          <span className="font-medium text-slate-900">{user.email}</span>
                          <span className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                            {user.role === 'provider' && (
                              <>
                                <span className="capitalize">{user.verification_status ?? 'unverified'}</span>
                                {user.is_deleted ? (
                                  <span className="rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-700">
                                    Deleted - pending permanent removal
                                  </span>
                                ) : user.is_blocked ? (
                                  <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">
                                    Blocked
                                  </span>
                                ) : null}
                              </>
                            )}
                            <span>{user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</span>
                            <span className="text-orange-700 group-open:rotate-180">⌄</span>
                          </span>
                        </summary>
                        <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
                          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {details.map(([label, value]) => (
                              <div key={label} className="min-w-0">
                                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
                                <dd className="mt-1 break-all text-sm text-slate-900">{value ?? '—'}</dd>
                              </div>
                            ))}
                          </dl>
                          {user.role === 'provider' && expandedAccountId === user.id && (
                            <div className="mt-5 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                              <CitizenshipPhoto
                                imageUrl={user.citizenship_front_url}
                                label="Citizenship front"
                              />
                              <CitizenshipPhoto
                                imageUrl={user.citizenship_back_url}
                                label="Citizenship back"
                              />
                            </div>
                          )}
                          {user.role === 'provider' && (
                            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                              {!user.is_deleted && (
                                <p className="w-full text-sm text-slate-600">
                                  Blocked providers cannot sign in until an admin unblocks them.
                                </p>
                              )}
                              {!user.is_deleted && user.verification_status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyProviderId === user.id}
                                    onClick={() => void setProviderVerification(user.id, 'approved')}
                                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyProviderId === user.id}
                                    onClick={() => void setProviderVerification(user.id, 'rejected')}
                                    className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {!user.is_deleted && (
                                <button
                                  type="button"
                                  disabled={busyAccountId === user.id}
                                  onClick={() => void setProviderBlocked(user.id, !user.is_blocked)}
                                  className={`rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                                    user.is_blocked ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'
                                  }`}
                                >
                                  {busyAccountId === user.id
                                    ? 'Updating...'
                                    : user.is_blocked
                                      ? 'Unblock provider'
                                      : 'Block provider'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyAccountId === user.id}
                                onClick={() => void deleteProvider(user)}
                                className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {user.is_deleted ? 'Permanently delete' : 'Delete provider'}
                              </button>
                            </div>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeSection === 'bookings' && <AdminBookingsSection />}
        </div>
      </main>
    </div>
  );
}
