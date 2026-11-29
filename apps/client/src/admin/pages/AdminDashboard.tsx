import { X } from 'lucide-react';
import { toast, ToastContainer, type Id } from 'react-toastify';
import { useEffect, useState, type FormEvent } from 'react';
import AdminNavbar, { type AdminSection } from '../components/AdminNavbar.js';
import 'react-toastify/dist/ReactToastify.css';

type AdminUser = {
  id: number;
  email: string;
  role: 'taker' | 'provider' | 'admin';
  verification_status: string | null;
  created_at: string | null;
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

function isAdminUser(value: unknown): value is AdminUser {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === 'number' &&
    typeof user.email === 'string' &&
    (user.role === 'taker' || user.role === 'provider' || user.role === 'admin') &&
    (typeof user.verification_status === 'string' || user.verification_status === null) &&
    (typeof user.created_at === 'string' || user.created_at === null)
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

function getApiError(value: unknown, fallback: string): string {
  return typeof value === 'object' && value !== null && 'error' in value
    ? String(value.error)
    : fallback;
}

function confirmCategoryDelete(categoryName: string): Promise<boolean> {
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
        <p className="font-semibold text-slate-900">Delete “{categoryName}”?</p>
        <p className="mt-1 text-sm text-slate-600">This category will be deactivated.</p>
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
          Delete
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

export default function AdminDashboard() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyProviderId, setBusyProviderId] = useState<number | null>(null);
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
        const [usersResponse, categoriesResponse] = await Promise.all([
          fetch(`${apiBaseUrl}/api/admin/users?page=1&limit=100`, { headers, signal: controller.signal }),
          fetch(`${apiBaseUrl}/api/admin/categories`, { headers, signal: controller.signal })
        ]);
        const [usersPayload, categoriesPayload]: [unknown, unknown] = await Promise.all([
          usersResponse.json(),
          categoriesResponse.json()
        ]);
        if (!usersResponse.ok) {
          throw new Error(getApiError(usersPayload, `Unable to load users (HTTP ${usersResponse.status})`));
        }
        if (!isAdminUsersResponse(usersPayload)) {
          throw new Error('Invalid users response from the server');
        }
        if (!categoriesResponse.ok) {
          throw new Error(getApiError(categoriesPayload, `Unable to load categories (HTTP ${categoriesResponse.status})`));
        }
        if (!isAdminCategoriesResponse(categoriesPayload)) {
          throw new Error('Invalid categories response from the server');
        }

        setUsers(usersPayload.users);
        setTotalUsers(usersPayload.pagination.total);
        setCategories(categoriesPayload.categories);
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
    if (!(await confirmCategoryDelete(category.name))) return;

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
        deletedCategory.id !== category.id ||
        deletedCategory.is_active
      ) {
        throw new Error('Invalid category response from the server');
      }

      setCategories((currentCategories) =>
        currentCategories.filter((currentCategory) => currentCategory.id !== category.id)
      );
      toast.success(`"${category.name}" category deleted.`);
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : 'Unable to delete category');
    } finally {
      setBusyCategoryId(null);
    }
  }

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.assign('/signin');
  }

  const pendingProviders = users.filter(
    (user) => user.role === 'provider' && user.verification_status === 'pending'
  );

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
            <section className="mb-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">Registered accounts</p>
                <p className="mt-2 text-3xl font-bold">{loading ? '—' : totalUsers}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">Pending reviews (latest 100 accounts)</p>
                <p className="mt-2 text-3xl font-bold">{loading ? '—' : pendingProviders.length}</p>
              </div>
            </section>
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
                  className="rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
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
                <h2 className="text-lg font-bold">Recent accounts</h2>
              </div>
              {loading ? (
                <p role="status" className="p-5 text-slate-600">Loading dashboard...</p>
              ) : users.length === 0 ? (
                <p className="p-5 text-slate-600">No accounts found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Email</th>
                        <th className="px-5 py-3 font-semibold">Account type</th>
                        <th className="px-5 py-3 font-semibold">Provider status</th>
                        <th className="px-5 py-3 font-semibold">Joined</th>
                        <th className="px-5 py-3 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((user) => (
                        <tr key={user.id}>
                          <td className="px-5 py-4 font-medium text-slate-900">{user.email}</td>
                          <td className="px-5 py-4 capitalize">{user.role}</td>
                          <td className="px-5 py-4">{user.role === 'provider' ? user.verification_status : '—'}</td>
                          <td className="px-5 py-4">
                            {user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-5 py-4">
                            {user.role === 'provider' && user.verification_status === 'pending' ? (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={busyProviderId === user.id}
                                  onClick={() => void setProviderVerification(user.id, 'approved')}
                                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busyProviderId === user.id}
                                  onClick={() => void setProviderVerification(user.id, 'rejected')}
                                  className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
