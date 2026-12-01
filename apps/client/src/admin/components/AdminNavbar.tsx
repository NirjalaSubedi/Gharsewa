export type AdminSection = 'overview' | 'categories' | 'accounts' | 'bookings';

type AdminNavbarProps = {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  onSignOut: () => void;
};

const adminSections = [
  { label: 'Overview', id: 'overview' as const },
  { label: 'Provider categories', id: 'categories' as const },
  { label: 'Accounts', id: 'accounts' as const },
  { label: 'View bookings', id: 'bookings' as const }
];

export default function AdminNavbar({
  activeSection,
  onSelectSection,
  onSignOut
}: AdminNavbarProps) {
  return (
    <aside className="w-full shrink-0 border-b border-slate-200 bg-white p-4 md:min-h-screen md:w-64 md:border-b-0 md:border-r md:p-5">
      <div className="md:sticky md:top-5">
        <p className="mb-6 font-bold text-orange-800">
          GharSewa <span className="text-slate-500">Admin</span>
        </p>
        <nav aria-label="Admin navigation" className="flex flex-col gap-2">
          {adminSections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => onSelectSection(section.id)}
              aria-current={activeSection === section.id ? 'page' : undefined}
              className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                activeSection === section.id
                  ? 'bg-orange-50 text-orange-800'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-orange-800'
              }`}
            >
              {section.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onSignOut}
            className="mt-4 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-orange-700 transition hover:bg-orange-50"
          >
            Sign out
          </button>
        </nav>
      </div>
    </aside>
  );
}
